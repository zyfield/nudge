export type SelectionInfo = {
  text: string;
  range: Range;
  rect: DOMRect;
  block: Element | null;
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

export function captureSelection(root: ShadowRoot): SelectionInfo | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;

  const text = selection.toString();
  if (!isSelectable(text)) return null;

  const range = selection.getRangeAt(0);
  if (root.host.contains(range.commonAncestorContainer)) return null;
  if (isEditable(range.startContainer) || isEditable(range.endContainer)) return null;

  const rect = range.getBoundingClientRect();
  return { text, range, rect, block: null };
}
