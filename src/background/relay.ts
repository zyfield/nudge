import { maxTokensFor, buildChatMessages, buildPolishMessages, buildTranslateMessages } from "../shared/prompts";
import type { ErrorCode, Request, Response } from "../shared/protocol";
import type { Settings } from "../shared/settings";
import { ApiError, type StreamOptions } from "./api";

export type RelayDeps = {
  getSettings(): Promise<Settings>;
  stream(options: StreamOptions): Promise<{ finish?: string }>;
};

export type Relay = {
  handle(request: Request, send: (response: Response) => void): Promise<void>;
  abort(id: string): void;
  abortAll(): void;
};

function codeOf(err: unknown): ErrorCode {
  if (err instanceof ApiError) return err.code;
  const code = (err as { code?: string } | null)?.code;
  if (code === "aborted" || code === "unauthorized" || code === "rate_limit" || code === "network") {
    return code;
  }
  return "network";
}

export function createRelay(deps: RelayDeps): Relay {
  const controllers = new Map<string, AbortController>();

  async function handle(request: Request, send: (response: Response) => void): Promise<void> {
    if (request.kind === "ping") {
      send({ id: request.id, event: "pong" });
      return;
    }
    if (request.kind === "abort") {
      controllers.get(request.id)?.abort();
      controllers.delete(request.id);
      return;
    }

    const controller = new AbortController();
    controllers.set(request.id, controller);

    const settings = await deps.getSettings();
    if (!settings.apiKey) {
      controllers.delete(request.id);
      send({ id: request.id, event: "error", code: "no_key" });
      return;
    }

    const messages =
      request.kind === "translate"
        ? buildTranslateMessages(request.text, request.context)
        : request.kind === "polish"
          ? buildPolishMessages(request.text, request.context, request.tone)
          : buildChatMessages(request.text, request.context, request.history, request.question);

    const chars =
      request.kind === "chat" ? request.text.length + request.question.length : request.text.length;
    const temperature = request.kind === "translate" ? 0.3 : 0.7;

    try {
      const { finish } = await deps.stream({
        apiKey: settings.apiKey,
        model: settings.model,
        messages,
        maxTokens: maxTokensFor(chars),
        temperature,
        signal: controller.signal,
        onDelta: (text) => send({ id: request.id, event: "delta", text }),
      });
      send({ id: request.id, event: "done", finish });
    } catch (err) {
      const code = codeOf(err);
      if (code !== "aborted") {
        send({ id: request.id, event: "error", code });
      }
    } finally {
      controllers.delete(request.id);
    }
  }

  return {
    handle,
    abort(id: string) {
      controllers.get(id)?.abort();
      controllers.delete(id);
    },
    abortAll() {
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
    },
  };
}
