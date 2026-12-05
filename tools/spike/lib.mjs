// Shared bits for the one-off DeepSeek API contract probes under tools/spike/.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Repository root, resolved from this file so the scripts run from any directory. */
export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const OUT_DIR = path.join(ROOT, ".spike");

/**
 * The key comes from DEEPSEEK_API_KEY, falling back to key.txt at the repository root
 * (which is gitignored). Exit with an explanation instead of a stack trace when neither exists.
 */
export function readKey() {
  const fromEnv = (process.env.DEEPSEEK_API_KEY || "").trim();
  if (fromEnv) return fromEnv;

  const file = path.join(ROOT, "key.txt");
  if (fs.existsSync(file)) {
    const key = fs.readFileSync(file, "utf8").trim();
    if (key) return key;
  }

  console.error(
    "No API key. Set DEEPSEEK_API_KEY, or put the key on the first line of key.txt at the repository root.",
  );
  process.exit(1);
}

/** Strip the key from anything that leaves the process. */
export function redact(text, key) {
  return String(text).split(key).join("<KEY>");
}

export function writeResult(name, value) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const file = path.join(OUT_DIR, name);
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
  console.log(`wrote ${path.relative(ROOT, file)}`);
}
