import { afterEach, describe, expect, it, vi } from "vitest";
import {
  insertAtRange,
  isReplaceableRange,
  prepareCaretInsertion,
  replaceInControl,
  replaceSelection,
} from "../src/content/replace";

function rangeIn(node: Node, start = 0, end?: number): Range {
  const range = document.createRange();
  const length = (node.textContent ?? "").length;
  range.setStart(node, start);
  range.setEnd(node, end ?? length);
  return range;
}

describe("replaceSelection", () => {
  it("replaces text inside a single text node and restores it", () => {
    document.body.innerHTML = "<p>Hello world.</p>";
    const p = document.querySelector("p")!;
    const node = p.firstChild!;
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, 5);

    const handle = replaceSelection(range, "Hi");
    expect(p.textContent).toBe("Hi world.");

    handle.undo();
    expect(p.textContent).toBe("Hello world.");
  });

  it("restores content across elements", () => {
    document.body.innerHTML = "<p>a <b>b</b> c</p>";
    const p = document.querySelector("p")!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 0);
    range.setEnd(p.lastChild!, 2);

    const before = p.innerHTML;
    const handle = replaceSelection(range, "X");
    expect(p.textContent).toBe("X");
    handle.undo();
    expect(p.textContent).toBe(before.replace(/<[^>]+>/g, ""));
  });

  it("restores only its own span, keeping later page edits", () => {
    document.body.innerHTML = "<p>Hello world.</p>";
    const p = document.querySelector("p")!;
    const node = p.firstChild!;
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, 5);

    const handle = replaceSelection(range, "Hi");
    (node as Text).data = "Hi there world."; // the page edited itself after the replace
    handle.undo();
    expect(p.textContent).toBe("Hello there world.");
  });

  it("refuses a collapsed range", () => {
    document.body.innerHTML = "<p>text</p>";
    const p = document.querySelector("p")!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 1);
    range.setEnd(p.firstChild!, 1);
    expect(isReplaceableRange(range)).toBe(false);
  });

  it("accepts a range inside one block", () => {
    document.body.innerHTML = "<p>text here</p>";
    const p = document.querySelector("p")!;
    expect(isReplaceableRange(rangeIn(p.firstChild!, 0, 4))).toBe(true);
  });

  it("refuses a range crossing blocks", () => {
    document.body.innerHTML = "<p>one</p><p>two</p>";
    const [a, b] = Array.from(document.querySelectorAll("p"));
    const range = document.createRange();
    range.setStart(a!.firstChild!, 0);
    range.setEnd(b!.firstChild!, 3);
    expect(isReplaceableRange(range)).toBe(false);
  });
});

describe("insertAtRange", () => {
  afterEach(() => {
    delete (document as { execCommand?: unknown }).execCommand;
  });

  it("inserts at a collapsed range and removes it on undo", () => {
    document.body.innerHTML = '<div contenteditable="true"><p>Hello world</p></div>';
    const p = document.querySelector("p")!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 5);
    range.collapse(true);

    const handle = insertAtRange(range, " there");
    expect(handle).not.toBeNull();
    expect(p.textContent).toBe("Hello there world");

    handle!.undo();
    expect(p.textContent).toBe("Hello world");
  });

  it("inserts at the end of a paragraph", () => {
    document.body.innerHTML = '<div contenteditable="true"><p>Hello</p></div>';
    const p = document.querySelector("p")!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 5);
    range.collapse(true);

    const handle = insertAtRange(range, " world")!;
    expect(p.textContent).toBe("Hello world");
    handle.undo();
    expect(p.textContent).toBe("Hello");
  });

  it("inserts into an empty contenteditable", () => {
    document.body.innerHTML = '<div contenteditable="true"></div>';
    const div = document.querySelector("div")!;
    const range = document.createRange();
    range.selectNodeContents(div);
    range.collapse(true);

    const handle = insertAtRange(range, "Draft")!;
    expect(div.textContent).toBe("Draft");
    handle.undo();
    expect(div.textContent).toBe("");
  });

  it("delegates a non-collapsed range to replaceSelection", () => {
    document.body.innerHTML = "<p>Hello world</p>";
    const p = document.querySelector("p")!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 0);
    range.setEnd(p.firstChild!, 5);

    const handle = insertAtRange(range, "Hi")!;
    expect(p.textContent).toBe("Hi world");
    handle.undo();
    expect(p.textContent).toBe("Hello world");
  });

  it("replaces a contenteditable selection through the editing command", () => {
    document.body.innerHTML = '<div contenteditable="true">Hello world</div>';
    const div = document.querySelector("div")!;
    div.focus();
    const range = document.createRange();
    range.setStart(div.firstChild!, 0);
    range.setEnd(div.firstChild!, 5);

    const exec = vi.fn((_command: string, _show: boolean, text?: string) => {
      if (text) div.textContent = `${text} world`;
      return true;
    });
    Object.defineProperty(document, "execCommand", { value: exec, configurable: true });

    const handle = insertAtRange(range, "Hi")!;
    expect(exec).toHaveBeenCalledWith("insertText", false, "Hi");
    expect(div.textContent).toBe("Hi world");
    handle.undo();
    expect(exec).toHaveBeenCalledWith("undo");
  });

  it("replaces a contenteditable selection without the editing command", () => {
    document.body.innerHTML = '<div contenteditable="true">Hello world</div>';
    const div = document.querySelector("div")!;
    const range = document.createRange();
    range.setStart(div.firstChild!, 0);
    range.setEnd(div.firstChild!, 5);

    const handle = insertAtRange(range, "Hi")!;
    expect(div.textContent).toBe("Hi world");
    handle.undo();
    expect(div.textContent).toBe("Hello world");
  });

  it("uses the editing command when the browser supports it", () => {
    document.body.innerHTML = '<div contenteditable="true">Hello</div>';
    const div = document.querySelector("div")!;
    div.focus();
    const range = document.createRange();
    range.setStart(div.firstChild!, 5);
    range.collapse(true);

    const exec = vi.fn((_command: string, _show: boolean, text?: string) => {
      if (text) div.textContent = `${div.textContent ?? ""}${text}`;
      return true;
    });
    Object.defineProperty(document, "execCommand", { value: exec, configurable: true });

    const handle = insertAtRange(range, " world")!;
    expect(exec).toHaveBeenCalledWith("insertText", false, " world");
    handle.undo();
    expect(exec).toHaveBeenCalledWith("undo");
  });

  it("does not insert twice when the editor applies the command after it returns", async () => {
    // Lexical — Figma's comment box — answers true and edits the DOM on its own
    // schedule. A fallback insertion then would land the text twice.
    document.body.innerHTML = '<div contenteditable="true"></div>';
    const div = document.querySelector("div")!;
    div.focus();
    const range = document.createRange();
    range.selectNodeContents(div);
    range.collapse(true);

    const exec = vi.fn((_command: string, _show: boolean, text?: string) => {
      if (text) {
        setTimeout(() => {
          div.textContent = `${div.textContent ?? ""}${text}`;
        }, 10);
      }
      return true;
    });
    Object.defineProperty(document, "execCommand", { value: exec, configurable: true });

    const handle = insertAtRange(range, "Draft");
    expect(handle).not.toBeNull();
    expect(exec).toHaveBeenCalledOnce();
    expect(div.textContent).toBe("");

    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(div.textContent).toBe("Draft");
  });

  it("refuses a range whose node has been removed", () => {
    document.body.innerHTML = "<p>Hello</p>";
    const p = document.querySelector("p")!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 5);
    range.collapse(true);
    p.remove();
    expect(insertAtRange(range, "x")).toBeNull();
  });
});

const box = (): DOMRect =>
  ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    width: 100,
    height: 30,
    right: 100,
    bottom: 30,
    toJSON: () => ({}),
  }) as DOMRect;

describe("replaceInControl", () => {
  it("replaces inside a textarea and puts the original back", () => {
    document.body.innerHTML = "<textarea>Hello world</textarea>";
    const area = document.querySelector("textarea")!;
    const handle = replaceInControl(area, 0, 5, "Hello", "Hi", box());
    expect(handle).not.toBeNull();
    expect(area.value).toBe("Hi world");
    expect(area.selectionStart).toBe(2);

    handle!.undo();
    expect(area.value).toBe("Hello world");
    expect(area.selectionStart).toBe(0);
    expect(area.selectionEnd).toBe(5);
  });

  it("works inside a text input", () => {
    document.body.innerHTML = '<input type="text" value="Hello world">';
    const input = document.querySelector("input")!;
    const handle = replaceInControl(input, 6, 11, "world", "there", box());
    expect(input.value).toBe("Hello there");
    handle!.undo();
    expect(input.value).toBe("Hello world");
  });

  it("refuses when the control changed since the selection", () => {
    document.body.innerHTML = "<textarea>Hello world</textarea>";
    const area = document.querySelector("textarea")!;
    area.value = "Something else";
    expect(replaceInControl(area, 0, 5, "Hello", "Hi", box())).toBeNull();
  });

  it("does not undo over edits made after the replace", () => {
    document.body.innerHTML = "<textarea>Hello world</textarea>";
    const area = document.querySelector("textarea")!;
    const handle = replaceInControl(area, 0, 5, "Hello", "Hi", box())!;
    area.value = "Hi world, edited";
    handle.undo();
    expect(area.value).toBe("Hi world, edited");
  });

  it("writes after the focus, so a field that re-renders on focus keeps the text", () => {
    // A controlled field such as Azure DevOps' Bolt textarea: blurring leaves
    // the DOM ahead of the model, and the render that focus triggers puts the
    // model value back. Writing before the focus would be erased right there.
    document.body.innerHTML = "<textarea>Hello world</textarea>";
    const area = document.querySelector("textarea")!;
    let model = area.value;
    area.addEventListener("focus", () => {
      area.value = model;
    });
    area.addEventListener("input", () => {
      model = area.value;
    });

    const handle = replaceInControl(area, 6, 11, "world", "there", box());
    expect(handle).not.toBeNull();
    expect(area.value).toBe("Hello there");
    expect(model).toBe("Hello there");
  });

  it("undoes after the focus, so a field that re-renders on focus gets the original back", () => {
    document.body.innerHTML = "<textarea>Hello world</textarea>";
    const area = document.querySelector("textarea")!;
    let model = area.value;
    area.addEventListener("focus", () => {
      area.value = model;
    });
    area.addEventListener("input", () => {
      model = area.value;
    });

    const handle = replaceInControl(area, 0, 0, "", "Draft ", box())!;
    expect(area.value).toBe("Draft Hello world");

    // Clicking the undo chip moves focus off the field first.
    area.blur();
    handle.undo();
    expect(area.value).toBe("Hello world");
    expect(model).toBe("Hello world");
  });

  it("gives up instead of reporting a write the page overwrote", () => {
    document.body.innerHTML = "<textarea></textarea>";
    const area = document.querySelector("textarea")!;
    area.addEventListener("input", () => {
      area.value = "";
    });
    expect(replaceInControl(area, 0, 0, "", "Draft", box())).toBeNull();
  });
});

describe("prepareCaretInsertion", () => {
  it("does not repeat a mention already in the field and separates the new body", () => {
    expect(prepareCaretInsertion("@Zak When are we releasing?", "@Zak", "", "@Zak")).toBe(
      " When are we releasing?",
    );
  });

  it("leaves existing whitespace alone and separates the text after the caret", () => {
    expect(prepareCaretInsertion("When are we releasing?", "@Zak ", "", "@Zak")).toBe(
      "When are we releasing?",
    );
    expect(prepareCaretInsertion("there", "Hello ", "world", "Hello world")).toBe(
      "there ",
    );
  });

  it("returns nothing when the generated text only repeats the existing mention", () => {
    expect(prepareCaretInsertion("@Zak", "@Zak", "", "@Zak")).toBe("");
  });
});
