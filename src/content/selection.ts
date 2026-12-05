export type ControlSelection = {
  control: HTMLInputElement | HTMLTextAreaElement;
  start: number;
  end: number;
};

export type SelectionInfo = {
  text: string;
  rect: DOMRect;
  /** True when the text lives somewhere the user can edit and we can write back. */
  editable: boolean;
  /** DOM range for page selections; null for input/textarea selections. */
  range: Range | null;
  control: ControlSelection | null;
};

const MIN_CHARS = 2;

export function isSelectable(text: string): boolean {
  return text.trim().length >= MIN_CHARS;
}

export function isEditable(node: Node | null): boolean {
  let el: Element | null = node instanceof Element ? node : (node?.parentElement ?? null);
  while (el) {
    const tag = el.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    const editable = el.getAttribute("contenteditable");
    if (editable === "" || editable === "true" || editable === "plaintext-only") return true;
    el = el.parentElement;
  }
  return false;
}

function activeTextControl(): HTMLInputElement | HTMLTextAreaElement | null {
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement) return active;
  if (active instanceof HTMLInputElement) return active;
  return null;
}

function controlRange(control: HTMLInputElement | HTMLTextAreaElement): { start: number; end: number } | null {
  try {
    const start = control.selectionStart;
    const end = control.selectionEnd;
    if (start === null || end === null || end <= start) return null;
    return { start, end };
  } catch {
    // Some input types throw on the selection API.
    return null;
  }
}

/**
 * A mirror element laid over the control, so the browser's own text layout tells
 * us where the selection is. Range rects are meaningless inside text controls.
 */
export function controlSelectionRect(
  control: HTMLInputElement | HTMLTextAreaElement,
  start: number,
  end: number,
): DOMRect | null {
  const box = control.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return null;

  const style = getComputedStyle(control);
  const mirror = document.createElement("div");
  mirror.setAttribute("aria-hidden", "true");
  const s = mirror.style;
  s.position = "fixed";
  s.visibility = "hidden";
  s.pointerEvents = "none";
  s.left = `${box.left}px`;
  s.top = `${box.top}px`;
  // The control's rendered content box is total width minus padding and
  // border; border-box plus the measured total keeps the mirror's text box
  // exactly as wide, whatever box-sizing the site uses.
  s.width = `${box.width}px`;
  s.height = `${box.height}px`;
  s.boxSizing = "border-box";
  s.overflow = "hidden";
  s.whiteSpace = control instanceof HTMLTextAreaElement ? "pre-wrap" : "pre";
  s.overflowWrap = "break-word";
  s.borderStyle = "solid";
  s.borderColor = "transparent";
  s.borderWidth = style.borderWidth;
  s.padding = style.padding;
  s.font = style.font;
  s.fontFamily = style.fontFamily;
  s.fontSize = style.fontSize;
  s.fontWeight = style.fontWeight;
  s.fontStyle = style.fontStyle;
  s.lineHeight = style.lineHeight;
  s.letterSpacing = style.letterSpacing;
  s.wordSpacing = style.wordSpacing;
  s.textTransform = style.textTransform;
  s.textIndent = style.textIndent;
  s.direction = style.direction;
  s.tabSize = style.tabSize;

  mirror.append(document.createTextNode(control.value.slice(0, start)));
  const span = document.createElement("span");
  span.textContent = control.value.slice(start, end);
  mirror.append(span);

  (document.body ?? document.documentElement).append(mirror);
  mirror.scrollTop = control.scrollTop;
  mirror.scrollLeft = control.scrollLeft;
  const rect = span.getBoundingClientRect();
  mirror.remove();

  // Layout is unavailable (tests, hidden pages): fall back to the control box.
  if (rect.width === 0 && rect.height === 0) return box;
  if (control instanceof HTMLInputElement) {
    const lineHeight =
      Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2 || box.height;
    return new DOMRect(rect.left, box.top + (box.height - lineHeight) / 2, rect.width, lineHeight);
  }
  return rect;
}

export function captureSelection(root: ShadowRoot): SelectionInfo | null {
  // A focused text control reports a bogus document range, so it is handled
  // before window.getSelection() is consulted at all.
  const control = activeTextControl();
  if (control) {
    if (root.host.contains(control)) return null;
    // Never ship a password selection to the model.
    if (control instanceof HTMLInputElement && control.type === "password") return null;
    const range = controlRange(control);
    if (!range) return null;
    const text = control.value.slice(range.start, range.end);
    if (!isSelectable(text)) return null;
    const rect = controlSelectionRect(control, range.start, range.end);
    if (!rect) return null;
    // A readonly field can be read and translated, but nothing can be written back.
    const editable = !control.readOnly;
    return { text, rect, editable, range: null, control: { control, ...range } };
  }

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;

  const text = selection.toString();
  if (!isSelectable(text)) return null;

  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  // Node.contains does not cross shadow boundaries, so also compare root nodes.
  if (root.host.contains(ancestor) || ancestor.getRootNode() === root) return null;

  const rect = range.getBoundingClientRect();
  return {
    text,
    rect,
    editable: isEditable(range.startContainer) || isEditable(range.endContainer),
    range,
    control: null,
  };
}

/** Fresh viewport rect for a captured selection (the page may have scrolled). */
export function selectionRect(info: SelectionInfo): DOMRect | null {
  if (info.control) {
    const { control, start, end } = info.control;
    if (!control.isConnected) return null;
    return controlSelectionRect(control, start, end);
  }
  if (!info.range || !info.range.startContainer.isConnected) return null;
  return info.range.getBoundingClientRect();
}
