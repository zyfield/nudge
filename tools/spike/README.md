# API contract probes

Two one-off scripts written while designing the DeepSeek request and response handling. They are not
part of the extension and not part of CI: they ask the live API a narrow question, and they exist so the
answer is a recorded fact rather than a recollection.

Both read the key from `DEEPSEEK_API_KEY`, falling back to `key.txt` at the repository root (gitignored),
write what they observed into `.spike/` (also gitignored), and redact the key from every field they emit.

| Script | Question it answers |
| --- | --- |
| `api-contract.mjs` | Non-stream vs stream response shapes, whether `thinking: {type: "disabled"}` is accepted, time to first token with thinking on and off, and the error body for an invalid key. |
| `stream-final.mjs` | Does the final stream chunk carry `finish_reason` and `usage`, and does `[DONE]` still follow it? |

```bash
# key from the environment
node tools/spike/api-contract.mjs
node tools/spike/stream-final.mjs

# or let them read key.txt at the repository root
echo 'sk-...' > key.txt
node tools/spike/stream-final.mjs
```

Each run makes a handful of small requests, so it costs a fraction of a cent.
