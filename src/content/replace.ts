import { isCrossBlock } from "./context";
import { closestEditable } from "./selection";
import { stripRepeatedMentions } from "../shared/mentions";

export type UndoHandle = { undo(): void; rect: DOMRect };

function isWordChar(char: string): boolean {
  return /[\p{L}\p{N}]/u.test(char);
}

function lastVisibleChar(text: string): string {
  return [...text.replace(/[\u200B\u2060]+$/u, "")].at(-1) ?? "";
}

function firstVisibleChar(text: string): string {
  return [...text.replace(/^[\u200B\u2060]+/u, "")][0] ?? "";
}

/** Keep a caret insertion from gluing words or a mention to the new body. */
export function prepareCaretInsertion(
  text: string,
  before: string,
  after: string,
  existingDraft: string,
): string {
  let next = stripRepeatedMentions(text, existingDraft);
  if (!next) return "";
  const prev = lastVisibleChar(before);
  if (prev && isWordChar(prev) && isWordChar(next[0]!)) next = ` ${next}`;
  const tail = next.at(-1) ?? "";
  const following = firstVisibleChar(after);
  if (following && isWordChar(tail) && isWordChar(following)) next += " ";
  return next;
}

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

function focusControl(control: HTMLInputElement | HTMLTextAreaElement): void {
  try {
    control.focus({ preventScroll: true });
  } catch {
    /* some controls refuse focus; the write below still fires */
  }
}

/**
 * Write one value into the control through the native setter, then replay the
 * edit as an input event so the page's own state (React and friends) follows.
 * Returns false when the page put its own value back — the caller must not
 * claim a write that did not land.
 */
function writeValue(
  control: HTMLInputElement | HTMLTextAreaElement,
  setValue: (value: string) => void,
  value: string,
  start: number,
  end: number,
  inputType: string,
  data?: string,
): boolean {
  setValue(value);
  try {
    control.setSelectionRange(start, end);
  } catch {
    /* selection API unsupported on this input type */
  }
  fireInput(control, inputType, data);
  return control.value === value;
}

/**
 * Swap the selected characters inside an input/textarea, keeping enough state
 * to put the original back. Returns null when the control changed under us or
 * when the page refused the write.
 *
 * Focusing has to come before the value: a controlled field (Azure DevOps'
 * Bolt textarea, any React input) re-renders on focus and pushes its own model
 * value back into the DOM, so text written while the field was blurred is gone
 * before the input event can carry it anywhere.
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
  const caret = start + text.length;
  const setValue = nativeValueSetter(control);

  focusControl(control);
  // A render can land between the focus and the write; one retry covers the
  // page that re-asserts its model a moment late.
  if (!writeValue(control, setValue, next, caret, caret, "insertReplacementText", text)) {
    focusControl(control);
    if (!writeValue(control, setValue, next, caret, caret, "insertReplacementText", text)) return null;
  }

  return {
    rect,
    undo() {
      // The user (or the site) may have edited the value after the replace; in
      // that case putting the old text back would destroy their work.
      if (control.value !== next) return;
      // Focus first here too: the field was blurred when the undo chip was
      // clicked, and a focus-time re-render would otherwise restore `next`.
      focusControl(control);
      writeValue(control, setValue, original, start, end, "historyUndo");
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
      let ok = false;
      try {
        ok = document.execCommand("insertText", false, text);
      } catch {
        ok = false;
      }
      // The command's own answer decides. A model-driven editor (Lexical, which
      // Figma's comment box runs on) accepts the command, returns true and
      // applies the edit after the call returns, so "the DOM has not changed
      // yet" does not mean it failed — and inserting a text node then would
      // land the text twice.
      if (ok) {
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
