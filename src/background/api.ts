import type { ChatMessage } from "../shared/prompts";
import type { ErrorCode } from "../shared/protocol";
import { SseDecoder } from "../shared/sse";

const DEEPSEEK_HOST = "api.deepseek.com";

/** The configured service, always addressed as its OpenAI-compatible endpoint. */
export function chatCompletionsUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

/**
 * `thinking` is a DeepSeek-only parameter; sending it to another
 * OpenAI-compatible provider is a 400 on most of them.
 */
function deepSeekThinkingOff(baseUrl: string): boolean {
  try {
    return new URL(baseUrl).hostname === DEEPSEEK_HOST;
  } catch {
    return false;
  }
}

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status?: number;

  constructor(code: ErrorCode, message?: string, status?: number) {
    super(message ?? code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export type StreamOptions = {
  apiKey: string;
  model: string;
  baseUrl: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature: number;
  signal: AbortSignal;
  onDelta: (text: string) => void;
};

export async function streamCompletion(opts: StreamOptions): Promise<{ finish?: string }> {
  let res: Response;
  try {
    res = await fetch(chatCompletionsUrl(opts.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opts.apiKey}`,
      },
      body: JSON.stringify({
        model: opts.model,
        messages: opts.messages,
        max_tokens: opts.maxTokens,
        temperature: opts.temperature,
        ...(deepSeekThinkingOff(opts.baseUrl) ? { thinking: { type: "disabled" } } : {}),
        stream: true,
        stream_options: { include_usage: true },
      }),
      signal: opts.signal,
    });
  } catch (err) {
    throw toApiError(err, opts.signal);
  }

  if (!res.ok) throw statusError(res.status);
  if (!res.body) throw new ApiError("network", "empty response body");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const sse = new SseDecoder();
  let finish: string | undefined;

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const payload of sse.push(decoder.decode(value, { stream: true }))) {
        if (payload === "[DONE]") continue;
        let json: unknown;
        try {
          json = JSON.parse(payload);
        } catch {
          continue;
        }
        const choice = (json as { choices?: Array<{ delta?: { content?: string }; finish_reason?: string }> })
          .choices?.[0];
        const text = choice?.delta?.content;
        if (typeof text === "string" && text.length > 0) opts.onDelta(text);
        if (choice?.finish_reason) finish = choice.finish_reason;
      }
    }
  } catch (err) {
    throw toApiError(err, opts.signal);
  }

  return { finish };
}

function statusError(status: number): ApiError {
  if (status === 401) return new ApiError("unauthorized", "invalid api key", status);
  if (status === 429) return new ApiError("rate_limit", "rate limited", status);
  return new ApiError("server", `http ${status}`, status);
}

function toApiError(err: unknown, signal: AbortSignal): ApiError {
  if (signal.aborted) return new ApiError("aborted", "aborted");
  if (err instanceof DOMException && err.name === "AbortError") {
    return new ApiError("aborted", "aborted");
  }
  return new ApiError("network", err instanceof Error ? err.message : "network error");
}
