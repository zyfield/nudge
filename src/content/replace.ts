import { isCrossBlock } from "./context";

export type UndoHandle = { undo(): void; rect: DOMRect };

/** A rewrite is only written back inside one block element. */
export function isReplaceableRange(range: Range): boolean {
  if (range.collapsed) return false;
  return !isCrossBlock(range);
}

function nativeValueSetter(control: HTMLInputElement | HTMLTextAreaElement): (value: string) => void {
  const proto =
    control instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  // The prototype setter keeps React-style controlled inputs in sync; a plain
  // `control.value = ...` can be swallowed by their value tracker.
  return setter ? (value) => setter.call(control, value) : (value) => (control.value = value);
}

function fireInput(control: HTMLInputElement | HTMLTextAreaElement, inputType: string, data?: string): void {
  const init = { bubbles: true, composed: true, inputType, data };
  const event = typeof InputEvent === "function" ? new InputEvent("input", init) : new Event("input", init);
  control.dispatchEvent(event);
}

/**
 * Swap the selected characters inside an input/textarea, keeping enough state
 * to put the original back. Returns null when the control changed under us.
 */
export function replaceInControl(
  control: HTMLInputElement | HTMLTextAreaElement,
  start: number,
  end: number,
  expected: string,
  text: string,
  rect: DOMRect,
): UndoHandle | null {
  if (control.value.slice(start, end) !== expected) return null;

  const original = control.value;
  const next = original.slice(0, start) + text + original.slice(end);
  const setValue = nativeValueSetter(control);
  setValue(next);
  try {
    control.focus({ preventScroll: true });
    const caret = start + text.length;
    control.setSelectionRange(caret, caret);
  } catch {
    /* selection API unsupported on this input type */
  }
  fireInput(control, "insertReplacementText", text);

  return {
    rect,
    undo() {
      // The user (or the site) may have edited the value after the replace; in
      // that case putting the old text back would destroy their work.
      if (control.value !== next) return;
      setValue(original);
      try {
        control.focus({ preventScroll: true });
        control.setSelectionRange(start, end);
      } catch {
        /* ignore */
      }
      fireInput(control, "historyUndo");
    },
  };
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
