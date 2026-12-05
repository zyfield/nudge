// Contract spike: verify the DeepSeek API facts the design depends on.
// Reads the key from ../key.txt and never prints or stores it.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
const keyPath = path.join(root, "key.txt");
const key = fs.readFileSync(keyPath, "utf8").trim();
const outDir = path.join(root, ".spike");
fs.mkdirSync(outDir, { recursive: true });

const BASE = "https://api.deepseek.com";
const results = { keyLen: key.length, keyPrefix: key.slice(0, 3), tests: [] };

function sanitize(s) {
  return s.split(key).join("<KEY>");
}

async function post(body, { stream = false, timeoutMs = 20000 } = {}) {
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
    rec.body = sanitize(text.slice(0, 800));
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
      rec.body = sanitize(await res.text());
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
        if (rec.rawLines.length < 3) rec.rawLines.push(sanitize(s.slice(0, 220)));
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
    rec.firstContentDeltaMs = (() => {
      const idx = rec.deltas.findIndex((d) => d.content);
      return idx >= 0 ? firstDeltaAt : null;
    })();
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
const goodKey = key;
const badKey = "sk-invalid-000000000000000000000000";
{
  const rec = { name: "D_bad_key" };
  try {
    const res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${badKey}` },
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

fs.writeFileSync(path.join(outDir, "api-contract.json"), JSON.stringify(results, null, 2));
console.log("done", results.tests.length, "tests");
