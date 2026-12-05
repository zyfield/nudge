import { isCrossBlock } from "./context";

export type UndoHandle = { undo(): void; rect: DOMRect };

/** A rewrite is only written back inside one block element. */
export function isReplaceableRange(range: Range): boolean {
  if (range.collapsed) return false;
  return !isCrossBlock(range);
}

/**
 * Swap the selected text for `text`, keeping everything needed to undo it.
 * A selection inside one text node is edited in place; anything else is
 * extracted into a fragment held by a span, which `undo` restores.
 */
export function replaceSelection(range: Range, text: string): UndoHandle {
  const rect = range.getBoundingClientRect();
  const start = range.startContainer;
  const end = range.endContainer;

  if (start === end && start.nodeType === Node.TEXT_NODE) {
    const node = start as Text;
    const original = node.data;
    const from = range.startOffset;
    const to = range.endOffset;
    const replaced = original.slice(from, to);
    node.data = original.slice(0, from) + text + original.slice(to);
    return {
      rect,
      undo() {
        const current = node.data;
        const at = current.indexOf(text, 0);
        // Only splice back the exact span we inserted; other edits by the
        // page between replace and undo are preserved.
        if (at !== -1 && current.slice(at, at + text.length) === text) {
          node.data = current.slice(0, at) + replaced + current.slice(at + text.length);
          return;
        }
        if (current === original.slice(0, from) + text + original.slice(to)) {
          node.data = original;
        }
      },
    };
  }

  const fragment = range.extractContents();
  const span = document.createElement("span");
  span.textContent = text;
  range.insertNode(span);

  return {
    rect,
    undo() {
      span.replaceWith(fragment);
    },
  };
}
