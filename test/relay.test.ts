import { describe, expect, it, vi } from "vitest";
import { createRelay } from "../src/background/relay";
import type { StreamOptions } from "../src/background/api";
import type { PageContext, Request, Response } from "../src/shared/protocol";

const ctx: PageContext = { title: "T", heading: "H", before: "b", after: "a", truncated: false };

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 10));

function collect(): { sent: Response[]; send: (r: Response) => void } {
  const sent: Response[] = [];
  return { sent, send: (r) => sent.push(r) };
}

describe("relay", () => {
  it("answers pong to ping", async () => {
    const relay = createRelay({
      getSettings: async () => ({ apiKey: "k", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
      stream: vi.fn(),
    });
    const { sent, send } = collect();
    await relay.handle({ id: "p", kind: "ping" }, send);
    expect(sent).toEqual([{ id: "p", event: "pong" }]);
  });

  it("errors with no_key when the key is empty", async () => {
    const relay = createRelay({
      getSettings: async () => ({ apiKey: "", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
      stream: vi.fn(),
    });
    const { sent, send } = collect();
    await relay.handle({ id: "1", kind: "translate", text: "x", context: ctx }, send);
    expect(sent.at(-1)).toMatchObject({ id: "1", event: "error", code: "no_key" });
  });

  it("errors with no_consent before streaming when a key exists without consent", async () => {
    const stream = vi.fn();
    const relay = createRelay({
      getSettings: async () => ({
        apiKey: "k",
        model: "deepseek-flash",
        baseUrl: "https://api.deepseek.com",
        privacyConsentVersion: 0,
      }),
      stream,
    });
    const { sent, send } = collect();
    await relay.handle({ id: "c", kind: "translate", text: "x", context: ctx }, send);
    expect(sent.at(-1)).toMatchObject({ id: "c", event: "error", code: "no_consent" });
    expect(stream).not.toHaveBeenCalled();
  });

  it("reports no_key before no_consent when both are missing", async () => {
    const relay = createRelay({
      getSettings: async () => ({
        apiKey: "",
        model: "deepseek-flash",
        baseUrl: "https://api.deepseek.com",
        privacyConsentVersion: 0,
      }),
      stream: vi.fn(),
    });
    const { sent, send } = collect();
    await relay.handle({ id: "both", kind: "translate", text: "x", context: ctx }, send);
    expect(sent.at(-1)).toMatchObject({ id: "both", event: "error", code: "no_key" });
  });

  it("errors with invalid_endpoint before streaming when a saved endpoint is no longer accepted", async () => {
    const stream = vi.fn();
    const relay = createRelay({
      getSettings: async () => ({
        apiKey: "k",
        model: "deepseek-flash",
        baseUrl: "http://my-proxy/v1",
        privacyConsentVersion: 1,
      }),
      stream,
    });
    const { sent, send } = collect();
    await relay.handle({ id: "endpoint", kind: "translate", text: "x", context: ctx }, send);
    expect(sent.at(-1)).toMatchObject({ id: "endpoint", event: "error", code: "invalid_endpoint" });
    expect(stream).not.toHaveBeenCalled();
  });

  it("forwards deltas and done", async () => {
    const stream = vi.fn(async (opts: { onDelta: (t: string) => void }) => {
      opts.onDelta("早");
      opts.onDelta("安");
      return { finish: "stop" };
    });
    const relay = createRelay({
      getSettings: async () => ({ apiKey: "k", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
      stream,
    });
    const { sent, send } = collect();
    await relay.handle({ id: "2", kind: "translate", text: "x", context: ctx }, send);
    expect(sent.map((r) => r.event)).toEqual(["delta", "delta", "done"]);
    const opts = stream.mock.calls[0]![0] as unknown as {
      messages: Array<{ content: string }>;
      maxTokens: number;
      temperature: number;
    };
    expect(opts.messages.at(-1)!.content).toContain("译文：");
    expect(opts.temperature).toBe(0.3);
    expect(opts.maxTokens).toBe(800);
  });

  it("uses the tone for polish requests", async () => {
    const stream = vi.fn(async (_opts: StreamOptions) => ({ finish: "stop" }));
    const relay = createRelay({
      getSettings: async () => ({ apiKey: "k", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
      stream,
    });
    const { send } = collect();
    await relay.handle({ id: "3", kind: "polish", text: "x", context: ctx, tone: "casual" }, send);
    const opts = stream.mock.calls[0]![0];
    expect(opts.messages.at(-1)!.content).toContain("更口语");
    expect(opts.temperature).toBe(0.7);
  });

  it("routes write requests through the writing prompt", async () => {
    const stream = vi.fn(async (_opts: StreamOptions) => ({ finish: "stop" }));
    const relay = createRelay({
      getSettings: async () => ({ apiKey: "k", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
      stream,
    });
    const { send } = collect();
    await relay.handle(
      {
        id: "w",
        kind: "write",
        gist: "谢谢对方的解释，说明我们下周三才能上线。",
        text: "",
        context: { ...ctx, lang: "en" },
        draft: "Hi team, here is the current plan.",
      },
      send,
    );
    const opts = stream.mock.calls[0]![0];
    const last = opts.messages.at(-1)!.content;
    expect(last).toContain("谢谢对方的解释");
    expect(last).toContain("Hi team, here is the current plan.");
    expect(last).toContain("只输出正文");
    expect(opts.temperature).toBe(0.7);
    expect(opts.maxTokens).toBeGreaterThanOrEqual(800);
  });

  it("passes the write tone into the writing prompt", async () => {
    const stream = vi.fn(async (_opts: StreamOptions) => ({ finish: "stop" }));
    const relay = createRelay({
      getSettings: async () => ({ apiKey: "k", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
      stream,
    });
    const { send } = collect();
    await relay.handle(
      { id: "wt", kind: "write", gist: "gist", text: "", context: ctx, tone: "concise" },
      send,
    );
    const opts = stream.mock.calls[0]![0];
    expect(opts.messages.at(-1)!.content).toContain("更简洁");
  });

  it("sends requests to the configured base URL", async () => {
    const stream = vi.fn(async (_opts: StreamOptions) => ({ finish: "stop" }));
    const relay = createRelay({
      getSettings: async () => ({
        apiKey: "k",
        model: "deepseek-flash",
        baseUrl: "https://openrouter.ai/api/v1",
        privacyConsentVersion: 1,
      }),
      stream,
    });
    const { send } = collect();
    await relay.handle({ id: "b", kind: "translate", text: "x", context: ctx }, send);
    expect(stream.mock.calls[0]![0].baseUrl).toBe("https://openrouter.ai/api/v1");
  });

  it("aborts the matching controller only", async () => {
    let seen: AbortSignal | undefined;
    const stream = vi.fn(async (opts: { signal: AbortSignal }) => {
      seen = opts.signal;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return {};
    });
    const relay = createRelay({
      getSettings: async () => ({ apiKey: "k", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
      stream,
    });
    const { send } = collect();
    const req: Request = { id: "a", kind: "translate", text: "x", context: ctx };
    const running = relay.handle(req, send);
    relay.abort("a");
    await running;
    expect(seen?.aborted).toBe(true);
  });

  it("reacts to an aborted stream quietly", async () => {
    const relay = createRelay({
      getSettings: async () => ({ apiKey: "k", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
      stream: vi.fn(async () => {
        throw Object.assign(new Error("aborted"), { code: "aborted" });
      }),
    });
    const { sent, send } = collect();
    await relay.handle({ id: "4", kind: "translate", text: "x", context: ctx }, send);
    await flush();
    expect(sent.some((r) => r.event === "error")).toBe(false);
  });

  it("errors with network when no first token arrives", async () => {
    const relay = createRelay(
      {
        getSettings: async () => ({ apiKey: "k", model: "deepseek-flash", baseUrl: "https://api.deepseek.com", privacyConsentVersion: 1 }),
        stream: vi.fn(
          (opts: StreamOptions) =>
            new Promise<{ finish?: string }>((_resolve, reject) => {
              opts.signal.addEventListener("abort", () =>
                reject(Object.assign(new Error("aborted"), { code: "aborted" })),
              );
            }),
        ),
      },
      { firstTokenTimeoutMs: 20 },
    );
    const { sent, send } = collect();
    await relay.handle({ id: "slow", kind: "translate", text: "x", context: ctx }, send);
    expect(sent.at(-1)).toMatchObject({ id: "slow", event: "error", code: "network" });
  });
});
