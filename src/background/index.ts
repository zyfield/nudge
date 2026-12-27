import { ApiError, streamCompletion } from "./api";
import { createRelay } from "./relay";
import { getSettings, hasPrivacyConsent, parseBaseUrl } from "../shared/settings";
import type { Request, Response } from "../shared/protocol";

void chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "nudge") return;
  // One relay per port: requests belong to the tab that opened it, so a
  // disconnect only aborts that tab's work.
  const relay = createRelay({ getSettings, stream: streamCompletion });
  port.onMessage.addListener((message: Request) => {
    void relay.handle(message, (response: Response) => {
      try {
        port.postMessage(response);
      } catch {
        // port already gone
      }
    });
  });
  port.onDisconnect.addListener(() => relay.abortAll());
});

export async function testConnection(): Promise<{ ok: boolean; code?: string }> {
  const settings = await getSettings();
  if (!settings.apiKey) return { ok: false, code: "no_key" };
  if (!hasPrivacyConsent(settings)) return { ok: false, code: "no_consent" };
  if (!parseBaseUrl(settings.baseUrl)) return { ok: false, code: "invalid_endpoint" };
  try {
    await streamCompletion({
      apiKey: settings.apiKey,
      model: settings.model,
      baseUrl: settings.baseUrl,
      messages: [{ role: "user", content: "ping" }],
      maxTokens: 4,
      temperature: 0,
      signal: new AbortController().signal,
      onDelta: () => {},
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, code: err instanceof ApiError ? err.code : "network" };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const kind = (message as { kind?: string } | null)?.kind;
  if (kind === "test_connection") {
    void testConnection().then(sendResponse);
    return true;
  }
  if (kind === "open_options") {
    void chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return true;
  }
  return false;
});

chrome.action.onClicked.addListener(() => {
  void chrome.runtime.openOptionsPage();
});
