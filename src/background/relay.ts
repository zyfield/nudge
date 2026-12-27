import { maxTokensFor, buildChatMessages, buildPolishMessages, buildTranslateMessages, buildWriteMessages } from "../shared/prompts";
import type { ErrorCode, Request, Response } from "../shared/protocol";
import { hasPrivacyConsent, parseBaseUrl, type Settings } from "../shared/settings";
import { ApiError, type StreamOptions } from "./api";

export type RelayDeps = {
  getSettings(): Promise<Settings>;
  stream(options: StreamOptions): Promise<{ finish?: string }>;
};

export type RelayOptions = { firstTokenTimeoutMs?: number };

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

export function createRelay(deps: RelayDeps, options: RelayOptions = {}): Relay {
  const controllers = new Map<string, AbortController>();
  const firstTokenTimeout = options.firstTokenTimeoutMs ?? 30_000;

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
    if (!hasPrivacyConsent(settings)) {
      controllers.delete(request.id);
      send({ id: request.id, event: "error", code: "no_consent" });
      return;
    }
    if (!parseBaseUrl(settings.baseUrl)) {
      controllers.delete(request.id);
      send({ id: request.id, event: "error", code: "invalid_endpoint" });
      return;
    }

    const messages =
      request.kind === "translate"
        ? buildTranslateMessages(request.text, request.context)
        : request.kind === "polish"
          ? buildPolishMessages(request.text, request.context, request.tone)
          : request.kind === "write"
            ? buildWriteMessages(
                request.gist,
                request.text,
                request.context,
                request.draft,
                request.tone ?? null,
              )
            : buildChatMessages(request.text, request.context, request.history, request.question);

    const chars =
      request.kind === "chat"
        ? request.text.length + request.question.length
        : request.kind === "write"
          ? request.gist.length + request.text.length + (request.draft?.length ?? 0)
          : request.text.length;
    const temperature = request.kind === "translate" ? 0.3 : 0.7;

    let timedOut = false;
    let firstTokenTimer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, firstTokenTimeout);

    try {
      const { finish } = await deps.stream({
        apiKey: settings.apiKey,
        model: settings.model,
        baseUrl: settings.baseUrl,
        messages,
        maxTokens: maxTokensFor(chars),
        temperature,
        signal: controller.signal,
        onDelta: (text) => {
          if (firstTokenTimer !== undefined) {
            clearTimeout(firstTokenTimer);
            firstTokenTimer = undefined;
          }
          send({ id: request.id, event: "delta", text });
        },
      });
      send({ id: request.id, event: "done", finish });
    } catch (err) {
      const code = timedOut ? "network" : codeOf(err);
      if (code !== "aborted") {
        send({ id: request.id, event: "error", code });
      }
    } finally {
      if (firstTokenTimer !== undefined) clearTimeout(firstTokenTimer);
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
