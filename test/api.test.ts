import { describe, expect, it, vi } from "vitest";
import { ApiError, streamCompletion, type StreamOptions } from "../src/background/api";

function sseResponse(chunks: string[], status = 200): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status, headers: { "content-type": "text/event-stream" } });
}

const base: Omit<StreamOptions, "onDelta"> = {
  apiKey: "sk-test",
  model: "deepseek-flash",
  baseUrl: "https://api.deepseek.com",
  messages: [{ role: "user", content: "hi" }],
  maxTokens: 100,
  temperature: 0.3,
  signal: new AbortController().signal,
};

describe("streamCompletion", () => {
  it("streams deltas across chunk boundaries and returns finish_reason", async () => {
    const chunks = [
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
      'data: {"choices":[{"delta":{"content"',
      ':"好"}}]}\n\n',
      'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"total_tokens":3}}\n\n',
      "data: [DONE]\n\n",
    ];
    vi.stubGlobal("fetch", vi.fn(async () => sseResponse(chunks)));
    const seen: string[] = [];
    const result = await streamCompletion({ ...base, onDelta: (t) => seen.push(t) });
    expect(seen.join("")).toBe("你好");
    expect(result.finish).toBe("stop");
  });

  it("sends the documented request body", async () => {
    const fetchMock = vi.fn(async () => sseResponse(["data: [DONE]\n\n"]));
    vi.stubGlobal("fetch", fetchMock);
    await streamCompletion({ ...base, onDelta: () => {} });
    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls[0]![0]).toBe("https://api.deepseek.com/chat/completions");
    const body = JSON.parse(String(calls[0]![1].body));
    expect(body.thinking).toEqual({ type: "disabled" });
    expect(body.stream).toBe(true);
    expect(body.stream_options).toEqual({ include_usage: true });
    expect(body.model).toBe("deepseek-flash");
  });

  it("calls a third-party base URL and drops the DeepSeek-only thinking param", async () => {
    const fetchMock = vi.fn(async () => sseResponse(["data: [DONE]\n\n"]));
    vi.stubGlobal("fetch", fetchMock);
    await streamCompletion({
      ...base,
      baseUrl: "https://openrouter.ai/api/v1",
      onDelta: () => {},
    });
    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls[0]![0]).toBe("https://openrouter.ai/api/v1/chat/completions");
    const body = JSON.parse(String(calls[0]![1].body));
    expect(body.thinking).toBeUndefined();
    expect(body.stream_options).toEqual({ include_usage: true });
  });

  it("maps 401 to unauthorized", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    await expect(streamCompletion({ ...base, onDelta: () => {} })).rejects.toMatchObject({
      code: "unauthorized",
      status: 401,
    });
  });

  it("maps 429 to rate_limit", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    await expect(streamCompletion({ ...base, onDelta: () => {} })).rejects.toMatchObject({
      code: "rate_limit",
    });
  });

  it("maps 500 to server", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    await expect(streamCompletion({ ...base, onDelta: () => {} })).rejects.toMatchObject({
      code: "server",
    });
  });

  it("maps a thrown fetch to network", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("boom"))));
    await expect(streamCompletion({ ...base, onDelta: () => {} })).rejects.toBeInstanceOf(ApiError);
  });

  it("maps an aborted request to aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new DOMException("aborted", "AbortError");
    }));
    await expect(
      streamCompletion({ ...base, signal: controller.signal, onDelta: () => {} }),
    ).rejects.toMatchObject({ code: "aborted" });
  });
});
