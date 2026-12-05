import { describe, expect, it } from "vitest";
import { isReplaceableRange, replaceSelection } from "../src/content/replace";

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
