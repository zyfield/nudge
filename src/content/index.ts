import { extractContext, isCrossBlock } from "./context";
import { canReplace } from "./card-state";
import { ChatSession } from "./chat-session";
import { isReplaceableRange, replaceSelection } from "./replace";
import { Toast } from "./ui/toast";
import { captureSelection, type SelectionInfo } from "./selection";
import { Card } from "./ui/card";
import { ensureHost, el, setTheme } from "./ui/host";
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
let menu: HTMLDivElement | null = null;
const session = new ChatSession();
let answer = "";

const toolbar = new Toolbar({
  onTranslate: () => startTranslate(),
  onPolish: () => startPolish(null),
  onMore: (rect) => openMenu(rect),
});

const card = new Card({
  onClose: () => closeCard(true),
  onSubmit: (question) => sendChat(question),
  onTone: (tone) => startPolish(tone),
  onReplace: () => replaceWithResult(),
  onRetry: () => retry(),
  onOpenOptions: () => void chrome.runtime.sendMessage({ kind: "open_options" }),
  onCopy: () => void copyResult(),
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
  toolbar.show(selection.rect, { canPolish: selection.text.length <= 2000 });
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

function selectionPayload(): { text: string; context: ReturnType<typeof extractContext> } | null {
  if (!current) return null;
  if (!current.range.startContainer.isConnected) return null;
  context = extractContext(current.range);
  return { text: current.text, context };
}

function openCard(mode: "translate" | "polish"): boolean {
  if (!current) return false;
  const anchor = toolbar.anchor;
  if (!anchor) return false;
  session.reset();
  answer = "";
  card.open(mode, current.text, current.range.getBoundingClientRect(), anchor);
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
            crossBlock: isCrossBlock(current.range),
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
  if (!current || lastRequest?.kind !== "polish") return;
  if (lastRequest.text !== current.text) return;
  if (!current.range.startContainer.isConnected) return;
  if (!isReplaceableRange(current.range)) return;
  const text = card.resultText;
  if (!text.trim()) return;

  const handle = replaceSelection(current.range, text);
  toast.show(overlay.root, handle.rect, () => handle.undo());
  closeCard(true);
  toolbar.hide();
}

async function copyResult(): Promise<void> {
  const text = card.textContentForCopy();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* ignore */
  }
  closeMenu();
}

function openMenu(rect: DOMRect): void {
  closeMenu();
  menu = el("div", "menu");
  const copy = el("button", undefined, "复制结果");
  copy.type = "button";
  copy.addEventListener("click", () => void copyResult());
  const options = el("button", undefined, "设置");
  options.type = "button";
  options.addEventListener("click", () => {
    void chrome.runtime.sendMessage({ kind: "open_options" });
    closeMenu();
  });
  menu.append(copy, options);
  menu.style.left = `${Math.max(8, rect.right - 128)}px`;
  menu.style.top = `${rect.bottom + 6}px`;
  overlay.root.append(menu);
}

function closeMenu(): void {
  menu?.remove();
  menu = null;
}

function closeCard(abort: boolean): void {
  if (abort) abortActive();
  card.close();
  closeMenu();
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
  if (!current || !current.range.startContainer.isConnected) return;
  if (!toolbar.visible && !card.isOpen) return;
  const rect = current.range.getBoundingClientRect();
  if (rect.bottom < 0 || rect.top > window.innerHeight) {
    toolbar.hide();
    closeCard(true);
    return;
  }
  const anchor = toolbar.anchor;
  const canPolish = current.text.length <= 2000;
  toolbar.show(rect, { canPolish });
  if (card.isOpen && anchor) card.reposition(rect, toolbar.anchor ?? anchor);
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
  if (event.key.startsWith("Arrow") || event.key === "Shift") scheduleRefresh();
});
document.addEventListener("keydown", onKeyDown, true);
document.addEventListener("pointerdown", onPointerDown, true);
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", () => {
  if (!current || !current.range.startContainer.isConnected) {
    toolbar.hide();
    return;
  }
  const rect = current.range.getBoundingClientRect();
  toolbar.show(rect, { canPolish: current.text.length <= 2000 });
  const anchor = toolbar.anchor;
  if (card.isOpen && anchor) card.reposition(rect, anchor);
});

// Test hook: lets the CDP harness tell "content script booted" from "never injected".
overlay.host.dataset.nudgeReady = "1";
