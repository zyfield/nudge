import { extractContext, isCrossBlock } from "./context";
import { canReplace } from "./card-state";
import { ChatSession } from "./chat-session";
import {
  insertAtRange,
  isReplaceableRange,
  prepareCaretInsertion,
  replaceInControl,
  replaceSelection,
} from "./replace";
import { Toast } from "./ui/toast";
import {
  captureSelection,
  closestEditable,
  isEditingTarget,
  selectionRect,
  type SelectionInfo,
} from "./selection";
import { Card } from "./ui/card";
import { ensureHost, setTheme } from "./ui/host";
import { themeFor } from "./ui/theme";
import { Toolbar } from "./ui/toolbar";
import type { Request, Response, Tone } from "../shared/protocol";
import { stripMentions } from "../shared/mentions";

const overlay = ensureHost();
let current: SelectionInfo | null = null;
let context = extractContext(document.createRange());
let port: chrome.runtime.Port | null = null;
let activeId: string | null = null;
let keepalive: number | undefined;
let debounce: number | undefined;
let typingIdle: number | undefined;
let suppressRefreshUntil = 0;
let lastRequest: Request | null = null;
const session = new ChatSession();
let answer = "";

const toolbar = new Toolbar({
  onTranslate: () => startTranslate(),
  onPolish: () => startPolish(null),
  onWrite: () => openWriteDialog(),
});

const card = new Card({
  onClose: () => closeCard(true),
  onSubmit: (question) => sendChat(question),
  onTone: (tone) => startPolish(tone),
  onReplace: () => replaceWithResult(),
  onRetry: () => retry(),
  onOpenOptions: () => void chrome.runtime.sendMessage({ kind: "open_options" }),
  onWriteSubmit: (gist, tone) => startWrite(gist, tone),
  onWriteTone: (tone) => retoneWrite(tone),
  onInsertWrite: () => insertWrite(),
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

function capsFor(selection: SelectionInfo): {
  editable: boolean;
  hasSelection: boolean;
  canPolish: boolean;
} {
  const hasSelection = selection.text.length > 0;
  return {
    editable: selection.editable,
    hasSelection,
    canPolish: hasSelection && selection.text.length <= 2000,
  };
}

function refresh(): void {
  if (Date.now() < suppressRefreshUntil) {
    toolbar.hide();
    return;
  }
  const selection = captureSelection(overlay.root);
  if (!selection) {
    toolbar.hide();
    // Focus sitting in the card means the page has no caret to show, which is
    // not a reason to throw the card away: keep it while the text it was
    // opened for is still in the page. A click on the page closes it through
    // pointerdown, and a new selection replaces it below.
    if (card.isOpen && anchorAlive(current)) return;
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

/** The text a card was opened for is still in the document. */
function anchorAlive(info: SelectionInfo | null): boolean {
  if (!info) return false;
  if (info.control) return info.control.control.isConnected;
  return !!info.range && info.range.startContainer.isConnected;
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
  // The selection and the field's own text lead the language sample: on a
  // localized site the interface language says nothing about the text.
  context = extractContext(
    contextRange(current),
    undefined,
    [current.text, draftFor(current) ?? ""].join("\n"),
  );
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

function openWriteDialog(): void {
  if (!current || !current.editable) return;
  const anchor = toolbar.anchor;
  const rect = selectionRect(current);
  if (!anchor || !rect) return;
  // Opening the form replaces whatever card was open; stop its stream now,
  // rather than waiting for the user to confirm a new request.
  abortActive();
  current.rect = rect;
  session.reset();
  answer = "";
  card.open("write", current.text, rect, anchor);
}

function draftFor(selection: SelectionInfo | null): string | undefined {
  if (!selection) return undefined;
  if (selection.control) {
    const value = selection.control.control.value.trim();
    return value ? value.slice(0, 1500) : undefined;
  }
  const root = selection.range ? closestEditable(selection.range.startContainer) : null;
  const text = (root?.innerText ?? root?.textContent ?? "").trim();
  return text ? text.slice(0, 1500) : undefined;
}

/** Text on each side of a caret in a contenteditable host. */
function caretSurroundings(range: Range): { before: string; after: string } {
  const root = closestEditable(range.startContainer);
  if (!root) return { before: "", after: "" };
  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(root);
  beforeRange.setEnd(range.startContainer, range.startOffset);
  const afterRange = document.createRange();
  afterRange.selectNodeContents(root);
  afterRange.setStart(range.endContainer, range.endOffset);
  return { before: beforeRange.toString(), after: afterRange.toString() };
}

function startWrite(gist: string, tone: Tone | null): void {
  const payload = selectionPayload();
  if (!payload) return;
  answer = "";
  card.startWriteAnswer(gist, tone);
  const rawDraft = draftFor(current);
  const draft = rawDraft ? stripMentions(rawDraft) : "";
  send({
    id: newId(),
    kind: "write",
    gist,
    text: payload.text,
    context: payload.context,
    draft: draft || undefined,
    tone: tone ?? undefined,
  });
}

/** A tone chip on the draft rewrites it in place from the same gist. */
function retoneWrite(tone: Tone | null): void {
  if (lastRequest?.kind !== "write") return;
  startWrite(lastRequest.gist, tone);
}

function insertWrite(): void {
  if (!current || !current.editable || lastRequest?.kind !== "write") return;
  let text = card.resultText.trim();
  if (!text) return;
  const rect = selectionRect(current);
  if (!rect) return;

  let handle: ReturnType<typeof replaceInControl> = null;
  if (current.control) {
    // Replace the selection, or insert at the caret when nothing is selected.
    const { control, start, end } = current.control;
    if (start === end) {
      const value = control.value;
      text = prepareCaretInsertion(
        text,
        value.slice(0, start),
        value.slice(end),
        draftFor(current) ?? value,
      );
      if (!text) return;
    }
    handle = replaceInControl(control, start, end, current.text, text, rect);
  } else if (current.range) {
    // The page may have changed while the dialog was open; never replace a
    // different span than the one the user asked about.
    if (current.range.toString() !== current.text) return;
    if (current.range.collapsed) {
      const { before, after } = caretSurroundings(current.range);
      text = prepareCaretInsertion(text, before, after, draftFor(current) ?? "");
      if (!text) return;
    }
    handle = insertAtRange(current.range, text);
  }
  if (!handle) {
    // The page refused the write (a controlled field put its own value back).
    // Keep the card and the draft so the user can retry somewhere else.
    toast.notice(
      overlay.root,
      rect,
      current.text.length > 0 ? "没能替换，页面没接受这次修改" : "没能插入，页面没接受这段文字",
    );
    return;
  }

  // The insertion fires focus/input events of its own; keep the toolbar from
  // popping back up over the text we just wrote.
  suppressRefreshUntil = Date.now() + 500;
  window.clearTimeout(typingIdle);
  toast.show(
    overlay.root,
    handle.rect,
    () => handle.undo(),
    current.text.length > 0 ? "已替换" : "已插入",
  );
  closeCard(true);
  toolbar.hide();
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
      if (lastRequest?.kind === "chat" || lastRequest?.kind === "write") answer += response.text;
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
  } else if (request.kind === "write") {
    card.startWriteAnswer(request.gist, request.tone ?? null);
    send({ ...request, id: newId() });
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
  if (!handle) {
    toast.notice(overlay.root, rect, "没能替换，页面没接受这次修改");
    return;
  }

  // The replacement fires an input event of its own; keep the caret toolbar
  // from popping back up over the text we just wrote.
  suppressRefreshUntil = Date.now() + 500;
  window.clearTimeout(typingIdle);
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
  // A real click is a fresh intent; do not let a just-finished insertion keep
  // the toolbar suppressed for this click.
  suppressRefreshUntil = 0;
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

/** After typing, bring the caret toolbar back once the user pauses. */
function scheduleTypingIdle(): void {
  window.clearTimeout(typingIdle);
  typingIdle = window.setTimeout(() => {
    typingIdle = undefined;
    if (Date.now() < suppressRefreshUntil || card.isOpen) return;
    const selection = captureSelection(overlay.root);
    if (!selection || !selection.collapsed) return;
    current = selection;
    themeNow();
    toolbar.show(selection.rect, capsFor(selection));
  }, 700);
}

document.addEventListener("mouseup", (event) => {
  if (insideOverlay(event)) return;
  scheduleRefresh();
});
document.addEventListener("focusin", (event) => {
  if (insideOverlay(event)) return;
  // Only a field the user could type in is worth a caret toolbar: apps move
  // focus to hidden sinks (Figma's `input.focus-target`) to keep shortcuts
  // alive, and treating that as a selection would close the open card.
  if (event.target instanceof Node && isEditingTarget(event.target)) scheduleRefresh();
});
document.addEventListener("keyup", (event) => {
  if (insideOverlay(event)) return;
  if (event.key.startsWith("Arrow") || event.key === "Shift") scheduleRefresh();
});
// Typing over a selection must take the toolbar (and a stale card) with it.
// The caret toolbar comes back once the user pauses.
document.addEventListener(
  "input",
  (event) => {
    if (insideOverlay(event)) return;
    toolbar.hide();
    closeCard(true);
    scheduleTypingIdle();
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
