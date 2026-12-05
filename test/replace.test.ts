import { describe, expect, it } from "vitest";
import { isReplaceableRange, replaceInControl, replaceSelection } from "../src/content/replace";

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
});
