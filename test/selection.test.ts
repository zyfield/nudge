import { beforeEach, describe, expect, it } from "vitest";
import { captureSelection, isEditable, isSelectable } from "../src/content/selection";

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

  it("ignores a focused input with a collapsed caret", () => {
    document.body.innerHTML = '<textarea>Hello world</textarea>';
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
});
