import { extractContext, isCrossBlock } from "./context";
import { canReplace } from "./card-state";
import { ChatSession } from "./chat-session";
import { isReplaceableRange, replaceInControl, replaceSelection } from "./replace";
import { Toast } from "./ui/toast";
import { captureSelection, selectionRect, type SelectionInfo } from "./selection";
import { Card } from "./ui/card";
import { ensureHost, setTheme } from "./ui/host";
import { themeFor } from "./ui/theme";
import { Toolbar } from "./ui/toolbar";
import type { Request, Response, Tone } from "../shared/protocol";

const overlay = ensureHost();
let current: SelectionInfo | null = null;
let context = extractContext(document.createRange());
let port: chrome.runtime.Port | null = null;
let activeId: string | null = null;
let keepalive: number | undefined;
let debounce: number | undefined;
let lastRequest: Request | null = null;
const session = new ChatSession();
let answer = "";

const toolbar = new Toolbar({
  onTranslate: () => startTranslate(),
  onPolish: () => startPolish(null),
});

const card = new Card({
  onClose: () => closeCard(true),
  onSubmit: (question) => sendChat(question),
  onTone: (tone) => startPolish(tone),
  onReplace: () => replaceWithResult(),
  onRetry: () => retry(),
  onOpenOptions: () => void chrome.runtime.sendMessage({ kind: "open_options" }),
});

overlay.root.append(toolbar.el, card.el);
const toast = new Toast();

function insideOverlay(event: Event): boolean {
  return event.composedPath().some((node) => node === overlay.host);
}

function themeNow(): void {
  const body = getComputedStyle(document.body).backgroundColor;
  const html = getComputedStyle(document.documentElement).backgroundColor;
  const background = body === "rgba(0, 0, 0, 0)" ? html : body;
  setTheme(themeFor(background === "rgba(0, 0, 0, 0)" ? "" : background));
}

function capsFor(selection: SelectionInfo): { editable: boolean; canPolish: boolean } {
  return { editable: selection.editable, canPolish: selection.text.length <= 2000 };
}

function refresh(): void {
  const selection = captureSelection(overlay.root);
  if (!selection) {
    toolbar.hide();
    closeCard(true);
    current = null;
    return;
  }
  if (card.isOpen && current && selection.text !== current.text) {
    closeCard(true);
  }
  current = selection;
  themeNow();
  toolbar.show(selection.rect, capsFor(selection));
}

function ensuredPort(): chrome.runtime.Port {
  if (port) return port;
  port = chrome.runtime.connect({ name: "nudge" });
  port.onMessage.addListener(onMessage);
  port.onDisconnect.addListener(() => {
    port = null;
    // The service worker went away mid-request; surface it instead of
    // leaving the card spinning forever.
    if (activeId) {
      activeId = null;
      stopKeepalive();
      card.showError("network");
    }
  });
  return port;
}

function post(request: Request): void {
  try {
    ensuredPort().postMessage(request);
  } catch {
    port = null;
    ensuredPort().postMessage(request);
  }
}

function startKeepalive(): void {
  stopKeepalive();
  keepalive = window.setInterval(() => {
    if (activeId) ensuredPort().postMessage({ id: activeId, kind: "ping" });
  }, 20_000);
}

function stopKeepalive(): void {
  if (keepalive !== undefined) window.clearInterval(keepalive);
  keepalive = undefined;
}

function abortActive(): void {
  if (activeId) {
    try {
      port?.postMessage({ id: activeId, kind: "abort" });
    } catch {
      /* port gone */
    }
  }
  activeId = null;
  stopKeepalive();
}

function send(request: Request): void {
  abortActive();
  lastRequest = request;
  activeId = request.id;
  post(request);
  startKeepalive();
}

function contextRange(selection: SelectionInfo): Range {
  if (selection.control) {
    const range = document.createRange();
    range.selectNode(selection.control.control);
    return range;
  }
  return selection.range as Range;
}

function selectionPayload(): { text: string; context: ReturnType<typeof extractContext> } | null {
  if (!current) return null;
  if (!selectionRect(current)) return null;
  context = extractContext(contextRange(current));
  return { text: current.text, context };
}

function openCard(mode: "translate" | "polish"): boolean {
  if (!current) return false;
  const anchor = toolbar.anchor;
  const rect = selectionRect(current);
  if (!anchor || !rect) return false;
  current.rect = rect;
  session.reset();
  answer = "";
  card.open(mode, current.text, rect, anchor);
  return true;
}

function startTranslate(): void {
  const payload = selectionPayload();
  if (!payload || !openCard("translate")) return;
  send({ id: newId(), kind: "translate", text: payload.text, context: payload.context });
}

function startPolish(tone: Tone | null): void {
  const payload = selectionPayload();
  if (!payload) return;
  if (!openCard("polish")) return;
  card.setTone(tone);
  send({
    id: newId(),
    kind: "polish",
    text: payload.text,
    context: payload.context,
    tone: tone ?? "formal",
  });
}

function sendChat(question: string): void {
  const payload = selectionPayload();
  if (!payload) return;
  session.append("user", question);
  answer = "";
  card.startChatAnswer(question);
  send({
    id: newId(),
    kind: "chat",
    text: payload.text,
    context: payload.context,
    history: session.history(),
    question,
  });
}

function newId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function onMessage(response: Response): void {
  if (response.id !== activeId) {
    if (response.event === "pong") return;
    return;
  }
  switch (response.event) {
    case "delta":
      if (lastRequest?.kind === "chat") answer += response.text;
      card.feed(response.text);
      break;
    case "done":
      if (lastRequest?.kind === "chat" && answer) session.append("assistant", answer);
      answer = "";
      card.finish(response.finish);
      if (lastRequest?.kind === "polish" && current) {
        card.setReplaceEnabled(
          canReplace({
            crossBlock: current.control ? false : !current.range || isCrossBlock(current.range),
            chars: current.text.length,
            finish: response.finish,
          }),
        );
      }
      activeId = null;
      stopKeepalive();
      break;
    case "error":
      card.showError(response.code);
      activeId = null;
      stopKeepalive();
      break;
    default:
      break;
  }
}

function retry(): void {
  const request = lastRequest;
  if (!request) return;
  if (request.kind === "translate") {
    startTranslate();
  } else if (request.kind === "polish") {
    startPolish(card.currentTone);
  } else if (request.kind === "chat") {
    card.startChatAnswer(request.question);
    send({ ...request, id: newId() });
  }
}

function replaceWithResult(): void {
  if (!current || !current.editable || lastRequest?.kind !== "polish") return;
  if (lastRequest.text !== current.text) return;
  const text = card.resultText;
  if (!text.trim()) return;
  const rect = selectionRect(current);
  if (!rect) return;

  const handle = current.control
    ? replaceInControl(current.control.control, current.control.start, current.control.end, current.text, text, rect)
    : current.range && isReplaceableRange(current.range)
      ? replaceSelection(current.range, text)
      : null;
  if (!handle) return;

  toast.show(overlay.root, handle.rect, () => handle.undo());
  closeCard(true);
  toolbar.hide();
}

function closeCard(abort: boolean): void {
  if (abort) abortActive();
  card.close();
  session.reset();
  answer = "";
}

function onPointerDown(event: Event): void {
  if (insideOverlay(event)) return;
  closeCard(true);
  toolbar.hide();
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  closeCard(true);
  toolbar.hide();
}

function onScroll(): void {
  if (!current) return;
  if (!toolbar.visible && !card.isOpen) return;
  const rect = selectionRect(current);
  if (!rect) {
    toolbar.hide();
    closeCard(true);
    return;
  }
  if (rect.bottom < 0 || rect.top > window.innerHeight) {
    toolbar.hide();
    closeCard(true);
    return;
  }
  toolbar.show(rect, capsFor(current));
  if (card.isOpen && toolbar.anchor) card.reposition(rect, toolbar.anchor);
}

function scheduleRefresh(): void {
  window.clearTimeout(debounce);
  debounce = window.setTimeout(refresh, 30);
}

document.addEventListener("mouseup", (event) => {
  if (insideOverlay(event)) return;
  scheduleRefresh();
});
document.addEventListener("keyup", (event) => {
  if (insideOverlay(event)) return;
  if (event.key.startsWith("Arrow") || event.key === "Shift") scheduleRefresh();
});
// Typing over a selection must take the toolbar (and a stale card) with it.
document.addEventListener(
  "input",
  (event) => {
    if (insideOverlay(event)) return;
    scheduleRefresh();
  },
  true,
);
// Textareas and inputs scroll their contents without scrolling the page.
document.addEventListener(
  "scroll",
  (event) => {
    if (current?.control && event.target === current.control.control) onScroll();
  },
  true,
);
document.addEventListener("keydown", onKeyDown, true);
document.addEventListener("pointerdown", onPointerDown, true);
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", () => {
  if (!current) {
    toolbar.hide();
    return;
  }
  const rect = selectionRect(current);
  if (!rect) {
    toolbar.hide();
    return;
  }
  toolbar.show(rect, capsFor(current));
  if (card.isOpen && toolbar.anchor) card.reposition(rect, toolbar.anchor);
});

// Test hook: lets the CDP harness tell "content script booted" from "never injected".
overlay.host.dataset.nudgeReady = "1";
