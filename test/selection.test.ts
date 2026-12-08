import { beforeEach, describe, expect, it } from "vitest";
import {
  captureSelection,
  closestEditable,
  isEditable,
  isEditingTarget,
  isSelectable,
} from "../src/content/selection";

const shadow = (): ShadowRoot => document.createElement("div").attachShadow({ mode: "open" });

const box = (x = 10, y = 20, w = 200, h = 40): DOMRect =>
  ({
    x,
    y,
    left: x,
    top: y,
    width: w,
    height: h,
    right: x + w,
    bottom: y + h,
    toJSON: () => ({}),
  }) as DOMRect;

beforeEach(() => {
  document.body.innerHTML = "";
  window.getSelection()?.removeAllRanges();
});

describe("isSelectable", () => {
  it("rejects empty and one-character selections", () => {
    expect(isSelectable("")).toBe(false);
    expect(isSelectable("a")).toBe(false);
    expect(isSelectable("  a  ")).toBe(false);
    expect(isSelectable("ab")).toBe(true);
  });
});

describe("isEditable", () => {
  it("treats inputs and contenteditable as editable", () => {
    document.body.innerHTML = '<input><div contenteditable="true">x</div><p>y</p>';
    expect(isEditable(document.querySelector("input"))).toBe(true);
    expect(isEditable(document.querySelector("div"))).toBe(true);
    expect(isEditable(document.querySelector("p"))).toBe(false);
  });

  it("finds the editable root for a node", () => {
    document.body.innerHTML = '<div contenteditable="true"><p>x</p></div>';
    const div = document.querySelector("div")!;
    expect(closestEditable(document.querySelector("p")!.firstChild!)).toBe(div);
    expect(closestEditable(document.body)).toBeNull();
  });
});

describe("captureSelection", () => {
  it("captures a page selection as read-only", () => {
    document.body.innerHTML = "<p>Hello world.</p>";
    const node = document.querySelector("p")!.firstChild!;
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, 5);
    const selection = window.getSelection()!;
    selection.addRange(range);

    const info = captureSelection(shadow());
    expect(info?.text).toBe("Hello");
    expect(info?.editable).toBe(false);
    expect(info?.collapsed).toBe(false);
    expect(info?.control).toBeNull();
    expect(info?.range).toBe(range);
  });

  it("captures a contenteditable selection as editable", () => {
    document.body.innerHTML = '<div contenteditable="true">Editable words</div>';
    const div = document.querySelector("div")!;
    const node = div.firstChild!;
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, 8);
    window.getSelection()!.addRange(range);

    const info = captureSelection(shadow());
    expect(info?.text).toBe("Editable");
    expect(info?.editable).toBe(true);
    expect(info?.control).toBeNull();
  });

  it("captures a textarea selection with its offsets", () => {
    document.body.innerHTML = "<textarea>Hello world</textarea>";
    const area = document.querySelector("textarea")!;
    area.focus();
    area.setSelectionRange(0, 5);
    area.getBoundingClientRect = () => box();

    const info = captureSelection(shadow());
    expect(info?.text).toBe("Hello");
    expect(info?.editable).toBe(true);
    expect(info?.control).toEqual({ control: area, start: 0, end: 5 });
    expect(info?.rect.top).toBe(20);
  });

  it("captures a text input selection", () => {
    document.body.innerHTML = '<input type="text" value="Hello world">';
    const input = document.querySelector("input")!;
    input.focus();
    input.setSelectionRange(6, 11);
    input.getBoundingClientRect = () => box();

    const info = captureSelection(shadow());
    expect(info?.text).toBe("world");
    expect(info?.editable).toBe(true);
    expect(info?.control?.control).toBe(input);
  });

  it("never captures a password field", () => {
    document.body.innerHTML = '<input type="password" value="hunter22">';
    const input = document.querySelector("input")!;
    input.focus();
    input.setSelectionRange(0, 6);
    expect(captureSelection(shadow())).toBeNull();
  });

  it("captures a readonly textarea as not editable", () => {
    document.body.innerHTML = '<textarea readonly>Hello world</textarea>';
    const area = document.querySelector("textarea")!;
    area.focus();
    area.setSelectionRange(0, 5);
    area.getBoundingClientRect = () => box();

    const info = captureSelection(shadow());
    expect(info?.text).toBe("Hello");
    expect(info?.editable).toBe(false);
  });

  it("captures a collapsed caret inside a textarea", () => {
    document.body.innerHTML = "<textarea>Hello world</textarea>";
    const area = document.querySelector("textarea")!;
    area.focus();
    area.setSelectionRange(3, 3);
    area.getBoundingClientRect = () => box();

    const info = captureSelection(shadow());
    expect(info?.text).toBe("");
    expect(info?.editable).toBe(true);
    expect(info?.collapsed).toBe(true);
    expect(info?.control).toEqual({ control: area, start: 3, end: 3 });
    expect(info?.rect).toBeTruthy();
  });

  it("captures a collapsed caret inside a text input", () => {
    document.body.innerHTML = '<input type="text" value="Hello world">';
    const input = document.querySelector("input")!;
    input.focus();
    input.setSelectionRange(6, 6);
    input.getBoundingClientRect = () => box();

    const info = captureSelection(shadow());
    expect(info?.collapsed).toBe(true);
    expect(info?.editable).toBe(true);
    expect(info?.control).toEqual({ control: input, start: 6, end: 6 });
  });

  it("captures a collapsed caret inside contenteditable", () => {
    document.body.innerHTML = '<div contenteditable="true">Editable words</div>';
    const div = document.querySelector("div")!;
    div.getBoundingClientRect = () => box();
    div.focus();
    const range = document.createRange();
    range.setStart(div.firstChild!, 4);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    const info = captureSelection(shadow());
    expect(info?.text).toBe("");
    expect(info?.editable).toBe(true);
    expect(info?.collapsed).toBe(true);
    expect(info?.range?.collapsed).toBe(true);
    expect(info?.control).toBeNull();
  });

  it("does not capture a zero-size contenteditable caret", () => {
    document.body.innerHTML = '<div contenteditable="true"></div>';
    const div = document.querySelector("div")!;
    const range = document.createRange();
    range.selectNodeContents(div);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    expect(captureSelection(shadow())).toBeNull();
  });

  it("anchors an element-anchored caret at the block's start, one line tall", () => {
    // RoosterJS (Alibaba Mail's compose box) parks an empty block's caret at
    // (div, 0), which has no line box; falling back to the editable's box put
    // the toolbar under the bottom edge of a full-page editor.
    document.body.innerHTML = '<div contenteditable="true"><div id="line"><br></div></div>';
    const editor = document.querySelector("div[contenteditable]")!;
    const line = document.getElementById("line")!;
    editor.getBoundingClientRect = () => box(0, 300, 900, 400);
    line.getBoundingClientRect = () => box(24, 320, 860, 23);
    line.style.lineHeight = "23px";

    const range = document.createRange();
    range.setStart(line, 0);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    const info = captureSelection(shadow());
    expect(info?.collapsed).toBe(true);
    expect(info?.rect.left).toBe(24);
    expect(info?.rect.top).toBe(320);
    expect(info?.rect.width).toBe(0);
    expect(info?.rect.height).toBe(23);
  });

  it("puts an empty editor's caret at its content start, not its bottom edge", () => {
    document.body.innerHTML = '<div contenteditable="true" id="editor"></div>';
    const editor = document.getElementById("editor")!;
    editor.getBoundingClientRect = () => box(0, 329, 1095, 254);
    editor.style.paddingTop = "16px";
    editor.style.paddingLeft = "24px";
    editor.style.lineHeight = "23px";

    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    const info = captureSelection(shadow());
    expect(info?.rect.left).toBe(24);
    expect(info?.rect.top).toBe(345);
    expect(info?.rect.height).toBe(23);
  });

  it("descends from the editor root to the block at the caret", () => {
    document.body.innerHTML = '<div contenteditable="true"><div id="line"><br></div></div>';
    const editor = document.querySelector("div[contenteditable]")!;
    const line = document.getElementById("line")!;
    editor.getBoundingClientRect = () => box(0, 300, 900, 400);
    line.getBoundingClientRect = () => box(24, 320, 860, 23);
    line.style.lineHeight = "23px";

    const range = document.createRange();
    range.setStart(editor, 0);
    range.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);

    const info = captureSelection(shadow());
    expect(info?.rect.top).toBe(320);
    expect(info?.rect.height).toBe(23);
  });

  it("does not capture a collapsed caret on a read-only page", () => {
    document.body.innerHTML = "<p>Hello world</p>";
    const range = document.createRange();
    range.setStart(document.querySelector("p")!.firstChild!, 3);
    range.collapse(true);
    window.getSelection()!.addRange(range);
    expect(captureSelection(shadow())).toBeNull();
  });

  it("does not capture a collapsed caret in a readonly control", () => {
    document.body.innerHTML = "<textarea readonly>Hello world</textarea>";
    const area = document.querySelector("textarea")!;
    area.focus();
    area.setSelectionRange(3, 3);
    expect(captureSelection(shadow())).toBeNull();
  });

  it("ignores a selection that lives inside the overlay shadow root", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    const p = document.createElement("p");
    p.textContent = "shadow text";
    root.append(p);
    const range = document.createRange();
    range.selectNodeContents(p);
    window.getSelection()!.addRange(range);
    expect(captureSelection(root)).toBeNull();
  });

  it("does not capture a caret in an invisible focus sink", () => {
    // Figma parks a 1×1 input above the viewport to keep shortcuts alive. It is
    // writable, so only the visibility rule keeps it out of the selection.
    document.body.innerHTML = '<input class="focus-target" tabindex="-1">';
    const input = document.querySelector("input")!;
    input.getBoundingClientRect = () => box(0, -200, 1, 16);
    input.focus();
    input.setSelectionRange(0, 0);
    expect(captureSelection(shadow())).toBeNull();
  });
});

describe("isEditingTarget", () => {
  it("accepts a visible editable field", () => {
    document.body.innerHTML = "<textarea></textarea>";
    const area = document.querySelector("textarea")!;
    area.getBoundingClientRect = () => box();
    expect(isEditingTarget(area)).toBe(true);
  });

  it("accepts a visible contenteditable", () => {
    document.body.innerHTML = '<div contenteditable="true">x</div>';
    const div = document.querySelector("div")!;
    div.getBoundingClientRect = () => box();
    expect(isEditingTarget(div)).toBe(true);
  });

  it("rejects a focus sink parked above the viewport", () => {
    document.body.innerHTML = '<input class="focus-target" readonly tabindex="-1">';
    const input = document.querySelector("input")!;
    input.getBoundingClientRect = () => box(0, -200, 1, 16);
    expect(isEditingTarget(input)).toBe(false);
  });

  it("rejects readonly and disabled fields", () => {
    document.body.innerHTML = "<textarea readonly></textarea><input disabled>";
    const area = document.querySelector("textarea")!;
    const input = document.querySelector("input")!;
    area.getBoundingClientRect = () => box();
    input.getBoundingClientRect = () => box();
    expect(isEditingTarget(area)).toBe(false);
    expect(isEditingTarget(input)).toBe(false);
  });

  it("rejects ordinary page text", () => {
    document.body.innerHTML = "<p>text</p>";
    expect(isEditingTarget(document.querySelector("p")!.firstChild)).toBe(false);
  });
});
