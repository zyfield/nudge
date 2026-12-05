import { isCrossBlock } from "./context";
import { closestEditable } from "./selection";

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
 * Insert generated text at a caret. Rich editors (Gmail, Jira) keep their own
 * model in sync only when the browser's editing command runs, so that is tried
 * first; a plain text node is the fallback for simple contenteditable hosts.
 */
export function insertAtRange(range: Range, text: string): UndoHandle | null {
  if (!range.startContainer.isConnected) return null;

  const editable = closestEditable(range.startContainer);
  const rect = range.getBoundingClientRect();
  const saved = range.cloneRange();
  const contentEditable =
    editable !== null &&
    editable.getAttribute("contenteditable") !== null &&
    editable.getAttribute("contenteditable") !== "false";

  // Rich editors (Gmail, Jira) keep their own model in sync only when the
  // browser's editing command runs. With a selection, the same command
  // replaces the selected text.
  if (editable && contentEditable && typeof document.execCommand === "function") {
    editable.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (selection) {
      selection.removeAllRanges();
      selection.addRange(saved);
      const before = editable.textContent ?? "";
      let ok = false;
      try {
        ok = document.execCommand("insertText", false, text);
      } catch {
        ok = false;
      }
      if (ok && (editable.textContent ?? "") !== before) {
        return {
          rect,
          undo() {
            try {
              document.execCommand("undo");
            } catch {
              /* the editor owns its undo stack */
            }
          },
        };
      }
    }
  }

  if (!range.collapsed) return replaceSelection(range, text);
  if (!editable) return null;

  const node = document.createTextNode(text);
  editable.focus({ preventScroll: true });
  saved.insertNode(node);
  const after = document.createRange();
  after.setStartAfter(node);
  after.collapse(true);
  const selection = window.getSelection();
  if (selection) {
    selection.removeAllRanges();
    selection.addRange(after);
  }

  const init = { bubbles: true, composed: true, inputType: "insertText", data: text };
  const event =
    typeof InputEvent === "function" ? new InputEvent("input", init) : new Event("input", init);
  editable.dispatchEvent(event);

  return {
    rect,
    undo() {
      if (node.parentNode) node.remove();
    },
  };
}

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
