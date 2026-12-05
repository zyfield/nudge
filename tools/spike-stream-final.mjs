// Verify the tail of a stream: last chunk carries finish_reason + usage, then [DONE].
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
const key = fs.readFileSync(path.join(root, "key.txt"), "utf8").trim();
const out = path.join(root, ".spike", "stream-final.json");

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

const rec = { status: res.status, contentType: res.headers.get("content-type"), chunks: [], sawDone: false, text: "" };
const reader = res.body.getReader();
const dec = new TextDecoder();
let buf = "";
while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  buf += dec.decode(value, { stream: true });
  const lines = buf.split("\n");
  buf = lines.pop() ?? "";
  for (const line of lines) {
    const s = line.trim();
    if (!s.startsWith("data:")) continue;
    const payload = s.slice(5).trim();
    if (payload === "[DONE]") { rec.sawDone = true; continue; }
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
    } catch { rec.badLine = s.slice(0, 200); }
  }
}
rec.chunkCount = rec.chunks.length;
rec.tail = rec.chunks.slice(-2);
fs.writeFileSync(out, JSON.stringify(rec, null, 2));
console.log("ok", rec.chunkCount);
