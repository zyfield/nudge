// Contract probe: the tail of a streamed response.
//
// Asks whether the last chunk carries `finish_reason` and `usage` and whether `[DONE]` still follows
// it — the extension's parser depends on both. Writes .spike/stream-final.json.
//
//   node tools/spike/stream-final.mjs        (DEEPSEEK_API_KEY or key.txt)
import { readKey, redact, writeResult } from "./lib.mjs";

const key = readKey();

const res = await fetch("https://api.deepseek.com/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
  body: JSON.stringify({
    model: "deepseek-flash",
    messages: [{ role: "user", content: "Say exactly: OK" }],
    max_tokens: 16,
    thinking: { type: "disabled" },
    stream: true,
    stream_options: { include_usage: true },
  }),
});

const rec = {
  status: res.status,
  contentType: res.headers.get("content-type"),
  chunks: [],
  sawDone: false,
  text: "",
};

if (!res.ok || !res.body) {
  rec.body = redact(await res.text(), key);
  writeResult("stream-final.json", rec);
  console.error(`request failed with ${res.status}, see .spike/stream-final.json`);
  process.exit(1);
}

const reader = res.body.getReader();
const dec = new TextDecoder();
let buf = "";
for (;;) {
  const { value, done } = await reader.read();
  if (done) break;
  buf += dec.decode(value, { stream: true });
  const lines = buf.split("\n");
  buf = lines.pop() ?? "";
  for (const line of lines) {
    const s = line.trim();
    if (!s.startsWith("data:")) continue;
    const payload = s.slice(5).trim();
    if (payload === "[DONE]") {
      rec.sawDone = true;
      continue;
    }
    try {
      const j = JSON.parse(payload);
      const ch = j.choices?.[0];
      rec.chunks.push({
        delta: ch?.delta?.content ?? null,
        finish: ch?.finish_reason ?? null,
        usage: j.usage ?? null,
        nChoices: j.choices?.length,
      });
      if (ch?.delta?.content) rec.text += ch.delta.content;
    } catch {
      rec.badLine = redact(s.slice(0, 200), key);
    }
  }
}

rec.chunkCount = rec.chunks.length;
rec.tail = rec.chunks.slice(-2);
writeResult("stream-final.json", rec);
console.log("ok", rec.chunkCount, "chunks, [DONE]:", rec.sawDone);
