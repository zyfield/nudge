/**
 * Incremental parser for server-sent-events bodies.
 *
 * `push` accepts arbitrary chunk boundaries; only complete `data:` lines are
 * returned, with the `data: ` prefix removed. `[DONE]` is passed through as-is.
 */
export class SseDecoder {
  private buffer = "";

  push(chunk: string): string[] {
    this.buffer += chunk;
    const out: string[] = [];
    let newline = this.buffer.indexOf("\n");
    while (newline !== -1) {
      const line = this.buffer.slice(0, newline).replace(/\r$/, "");
      this.buffer = this.buffer.slice(newline + 1);
      const payload = payloadOf(line);
      if (payload !== null) out.push(payload);
      newline = this.buffer.indexOf("\n");
    }
    return out;
  }

  flush(): string[] {
    const rest = this.buffer.replace(/\r$/, "");
    this.buffer = "";
    const payload = payloadOf(rest);
    return payload === null ? [] : [payload];
  }
}

function payloadOf(line: string): string | null {
  if (!line.startsWith("data:")) return null;
  let payload = line.slice("data:".length);
  if (payload.startsWith(" ")) payload = payload.slice(1);
  return payload === "" ? null : payload;
}
