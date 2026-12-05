// Contract probe: the DeepSeek API facts the extension depends on.
//
// Checks the non-stream and stream shapes, that `thinking: {type:"disabled"}` is accepted, how long
// the first token takes, and what an invalid key returns. Writes .spike/api-contract.json.
//
//   node tools/spike/api-contract.mjs        (DEEPSEEK_API_KEY or key.txt)
import { readKey, redact, writeResult } from "./lib.mjs";

const key = readKey();
const BASE = "https://api.deepseek.com";
const results = { keyLength: key.length, tests: [] };

async function post(body, { timeoutMs = 20000 } = {}) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
      signal: ac.signal,
    });
    return { res, t0, ac };
  } finally {
    clearTimeout(timer);
  }
}

async function testNonStream(name, body) {
  const rec = { name };
  try {
    const { res, t0 } = await post(body);
    rec.status = res.status;
    rec.contentType = res.headers.get("content-type");
    const text = await res.text();
    rec.ms = Date.now() - t0;
    rec.body = redact(text.slice(0, 800), key);
    try {
      const j = JSON.parse(text);
      rec.finishReason = j.choices?.[0]?.finish_reason;
      rec.usage = j.usage;
      rec.modelBack = j.model;
      rec.contentPreview = j.choices?.[0]?.message?.content?.slice(0, 40);
      rec.reasoningPreview = j.choices?.[0]?.message?.reasoning_content?.slice(0, 40) ?? null;
      rec.error = j.error ? { type: j.error.type, message: j.error.message } : null;
    } catch {}
  } catch (e) {
    rec.errorThrown = String(e?.message || e);
  }
  results.tests.push(rec);
}

async function testStream(name, body, stopAfterDeltas = 4) {
  const rec = { name, deltas: [], rawLines: [] };
  try {
    const { res, ac } = await post(body);
    rec.status = res.status;
    rec.contentType = res.headers.get("content-type");
    if (!res.body) {
      rec.body = redact(await res.text(), key);
      results.tests.push(rec);
      return;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let firstDeltaAt = null;
    let done = false;
    const t0 = Date.now();
    while (!done) {
      const { value, done: ended } = await reader.read();
      if (ended) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const s = line.trim();
        if (!s.startsWith("data:")) continue;
        if (rec.rawLines.length < 3) rec.rawLines.push(redact(s.slice(0, 220), key));
        const payload = s.slice(5).trim();
        if (payload === "[DONE]") {
          rec.sawDone = true;
          done = true;
          break;
        }
        try {
          const j = JSON.parse(payload);
          const ch = j.choices?.[0];
          const delta = ch?.delta ?? {};
          if (firstDeltaAt === null && (delta.content || delta.reasoning_content)) {
            firstDeltaAt = Date.now() - t0;
          }
          if (delta.content || delta.reasoning_content || ch?.finish_reason) {
            rec.deltas.push({
              content: delta.content ?? null,
              reasoning: delta.reasoning_content ? delta.reasoning_content.slice(0, 20) : null,
              finish: ch?.finish_reason ?? null,
              usage: j.usage ?? null,
            });
          }
          if (ch?.finish_reason) {
            rec.finishReason = ch.finish_reason;
            rec.usage = j.usage;
          }
          if (rec.deltas.length >= stopAfterDeltas && !ch?.finish_reason) {
            ac.abort();
            done = true;
            break;
          }
        } catch {}
      }
    }
    rec.firstDeltaMs = firstDeltaAt;
    rec.firstContentDeltaMs = rec.deltas.some((d) => d.content) ? firstDeltaAt : null;
  } catch (e) {
    rec.errorThrown = String(e?.message || e);
  }
  results.tests.push(rec);
}

// A. non-stream, thinking disabled, tiny output
await testNonStream("A_nonstream_thinking_disabled", {
  model: "deepseek-flash",
  messages: [{ role: "user", content: "Reply with exactly: OK" }],
  max_tokens: 16,
  thinking: { type: "disabled" },
});

// B. stream, same params
await testStream("B_stream_thinking_disabled", {
  model: "deepseek-flash",
  messages: [{ role: "user", content: "Count from 1 to 10, comma separated." }],
  max_tokens: 48,
  thinking: { type: "disabled" },
  stream: true,
  stream_options: { include_usage: true },
});

// C. default thinking (omitted) — compare time to first token
await testStream("C_stream_thinking_default", {
  model: "deepseek-flash",
  messages: [{ role: "user", content: "Say OK." }],
  max_tokens: 32,
  stream: true,
});

// D. invalid key -> error shape
{
  const rec = { name: "D_bad_key" };
  try {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer sk-invalid-000000000000000000000000",
      },
      body: JSON.stringify({
        model: "deepseek-flash",
        messages: [{ role: "user", content: "hi" }],
        max_tokens: 4,
      }),
    });
    rec.status = res.status;
    rec.body = (await res.text()).slice(0, 400);
  } catch (e) {
    rec.errorThrown = String(e?.message || e);
  }
  results.tests.push(rec);
}

writeResult("api-contract.json", results);
console.log("done", results.tests.length, "tests");
