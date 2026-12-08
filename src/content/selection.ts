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
  /** True for a bare caret (no selected text). */
  collapsed: boolean;
  /** DOM range for page selections; null for input/textarea selections. */
  range: Range | null;
  control: ControlSelection | null;
};

const MIN_CHARS = 2;

export function isSelectable(text: string): boolean {
  return text.trim().length >= MIN_CHARS;
}

function editableAncestor(node: Node | null): HTMLElement | null {
  let el: Element | null = node instanceof Element ? node : (node?.parentElement ?? null);
  while (el) {
    const tag = el.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea") return el as HTMLElement;
    const editable = el.getAttribute("contenteditable");
    if (editable === "" || editable === "true" || editable === "plaintext-only") {
      return el as HTMLElement;
    }
    el = el.parentElement;
  }
  return null;
}

export function isEditable(node: Node | null): boolean {
  return editableAncestor(node) !== null;
}

/** The input/textarea/contenteditable element a node belongs to, if any. */
export function closestEditable(node: Node | null): HTMLElement | null {
  return editableAncestor(node);
}

/**
 * Whether the user can see the element at all. Apps park a 1×1 input above the
 * viewport (Figma's `input.focus-target`) to keep keyboard shortcuts alive; a
 * caret there is nothing anyone selected.
 */
function isRendered(el: HTMLElement): boolean {
  const check = (el as HTMLElement & { checkVisibility?: (options?: object) => boolean }).checkVisibility;
  if (typeof check === "function" && !check.call(el, { opacityProperty: true, visibilityProperty: true })) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  return rect.bottom > 0 && rect.top < window.innerHeight;
}

/**
 * A focused element the user could be typing in right now: an editable that is
 * visible and not a read-only or disabled control. Focus moving to a hidden
 * focus sink says nothing about what the user is doing.
 */
export function isEditingTarget(node: Node | null): boolean {
  const root = editableAncestor(node);
  if (!root) return false;
  if (root instanceof HTMLInputElement || root instanceof HTMLTextAreaElement) {
    if (root.disabled || root.readOnly) return false;
  }
  return isRendered(root);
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
    if (start === null || end === null || end < start) return null;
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
  // A zero-width space gives a collapsed caret a measurable line box.
  span.textContent = start === end ? "\u200b" : control.value.slice(start, end);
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
    return new DOMRect(
      rect.left,
      box.top + (box.height - lineHeight) / 2,
      start === end ? 0 : rect.width,
      lineHeight,
    );
  }
  if (start === end) {
    const lineHeight = Number.parseFloat(style.lineHeight) || rect.height || box.height;
    return new DOMRect(rect.left, rect.top, 0, lineHeight);
  }
  return rect;
}

/** The viewport rect of a collapsed caret, falling back to its editable element. */
/** One line's height for the element, with a fallback when it computes to `normal`. */
function lineHeightOf(style: CSSStyleDeclaration): number {
  const line = Number.parseFloat(style.lineHeight);
  if (Number.isFinite(line) && line > 0) return line;
  const font = Number.parseFloat(style.fontSize);
  return Number.isFinite(font) && font > 0 ? font * 1.4 : 20;
}

/**
 * A caret-sized rect at the start of a block: where the caret is in a block that
 * has no line box to measure (an empty editor, or a caret parked between child
 * elements). The padding belongs to the caret's home; the block's whole height
 * does not — a compose box is hundreds of pixels tall.
 */
function blockStartRect(block: Element, box: DOMRect): DOMRect {
  const style = getComputedStyle(block);
  const px = (value: string): number => Number.parseFloat(value) || 0;
  const line = lineHeightOf(style);
  const inner = Math.max(0, box.height - px(style.paddingTop) - px(style.paddingBottom));
  return new DOMRect(
    box.left + px(style.paddingLeft),
    box.top + px(style.paddingTop),
    0,
    inner > 0 ? Math.min(inner, line) : line,
  );
}

/** The viewport rect of a collapsed caret, falling back to the line it sits on. */
function caretRect(range: Range): DOMRect | null {
  const direct = range.getBoundingClientRect();
  if (direct.width > 0 || direct.height > 0) return direct;

  const first = typeof range.getClientRects === "function" ? range.getClientRects()[0] : undefined;
  if (first && (first.width > 0 || first.height > 0)) return first;

  // A caret resting between element children has no line box of its own:
  // RoosterJS (Alibaba Mail, Azure DevOps) parks an empty block's caret at
  // (div, 0). Anchor on that block at its start — a caret-sized rect — rather
  // than on the whole editable, whose bottom edge can be a screen away.
  const root = closestEditable(range.startContainer);
  let block: Element | null = null;
  if (range.startContainer.nodeType === Node.ELEMENT_NODE) {
    const el = range.startContainer as Element;
    block = el;
    if (el === root) {
      const kid = el.childNodes[range.startOffset] ?? el.childNodes[range.startOffset - 1];
      if (kid && kid.nodeType === Node.ELEMENT_NODE) block = kid as Element;
    }
  } else {
    block = range.startContainer.parentElement;
  }
  const box = block?.getBoundingClientRect();
  if (block && box && (box.width > 0 || box.height > 0)) return blockStartRect(block, box);

  if (root) {
    const rootBox = root.getBoundingClientRect();
    return rootBox.width === 0 && rootBox.height === 0 ? null : rootBox;
  }
  return null;
}

export function captureSelection(root: ShadowRoot): SelectionInfo | null {
  // A focused text control reports a bogus document range, so it is handled
  // before window.getSelection() is consulted at all.
  const control = activeTextControl();
  if (control) {
    if (root.host.contains(control)) return null;
    // Never ship a password selection to the model.
    if (control instanceof HTMLInputElement && control.type === "password") return null;
    // A focused focus sink is not a field the user is looking at.
    if (!isRendered(control)) return null;
    const range = controlRange(control);
    if (!range) return null;
    const collapsed = range.start === range.end;
    // A readonly field can be read and translated, but nothing can be written
    // back and there is no caret toolbar to offer.
    if (collapsed && control.readOnly) return null;
    const text = collapsed ? "" : control.value.slice(range.start, range.end);
    if (!collapsed && !isSelectable(text)) return null;
    const rect = controlSelectionRect(control, range.start, range.end);
    if (!rect) return null;
    const editable = !control.readOnly;
    return { text, rect, editable, collapsed, range: null, control: { control, ...range } };
  }

  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;

  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  // Node.contains does not cross shadow boundaries, so also compare root nodes.
  if (root.host.contains(ancestor) || ancestor.getRootNode() === root) return null;

  if (selection.isCollapsed) {
    if (!isEditable(range.startContainer) && !isEditable(range.endContainer)) return null;
    const rect = caretRect(range);
    if (!rect) return null;
    return { text: "", rect, editable: true, collapsed: true, range, control: null };
  }

  const text = selection.toString();
  if (!isSelectable(text)) return null;

  const rect = range.getBoundingClientRect();
  return {
    text,
    rect,
    editable: isEditable(range.startContainer) || isEditable(range.endContainer),
    collapsed: false,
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
  return info.range.collapsed ? caretRect(info.range) : info.range.getBoundingClientRect();
}
