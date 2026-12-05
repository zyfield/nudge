import { describe, expect, it } from "vitest";
import { SseDecoder } from "../src/shared/sse";

describe("SseDecoder", () => {
  it("returns one payload per data line", () => {
    const d = new SseDecoder();
    expect(d.push('data: {"a":1}\n\ndata: {"b":2}\n\n')).toEqual(['{"a":1}', '{"b":2}']);
  });

  it("buffers a payload split across chunks", () => {
    const d = new SseDecoder();
    expect(d.push('data: {"a"')).toEqual([]);
    expect(d.push(':1}\n\n')).toEqual(['{"a":1}']);
  });

  it("ignores comment lines and blank lines", () => {
    const d = new SseDecoder();
    expect(d.push(": keepalive\n\ndata: x\n\n")).toEqual(["x"]);
  });

  it("handles CRLF", () => {
    const d = new SseDecoder();
    expect(d.push("data: x\r\n\r\n")).toEqual(["x"]);
  });

  it("passes [DONE] through untouched", () => {
    const d = new SseDecoder();
    expect(d.push("data: [DONE]\n\n")).toEqual(["[DONE]"]);
  });
});
