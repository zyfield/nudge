import { afterEach, describe, expect, it } from "vitest";
import { extractContext, isCrossBlock, nearestBlock } from "../src/content/context";

function rangeIn(node: Node): Range {
  const range = document.createRange();
  range.selectNodeContents(node);
  return range;
}

describe("context", () => {
  afterEach(() => {
    document.documentElement.lang = "";
  });

  it("includes the document language", () => {
    document.documentElement.lang = "en";
    document.body.innerHTML = "<p>hello</p>";
    const ctx = extractContext(rangeIn(document.querySelector("p")!));
    expect(ctx.lang).toBe("en");
  });

  it("omits lang when the page does not declare one", () => {
    document.documentElement.lang = "";
    document.body.innerHTML = "<p>hello</p>";
    const ctx = extractContext(rangeIn(document.querySelector("p")!));
    expect(ctx.lang).toBeUndefined();
  });

  it("falls back to the first heading inside main", () => {
    document.body.innerHTML = "<main><p>body text</p><h1>Issue title</h1></main>";
    const ctx = extractContext(rangeIn(document.querySelector("main p")!));
    expect(ctx.heading).toBe("Issue title");
  });

  it("collects title, heading and neighbouring paragraphs", () => {
    document.title = "Doc";
    document.body.innerHTML = "<h2>Title</h2><p>one</p><p>two</p><p>three</p>";
    const second = document.querySelectorAll("p")[1]!;
    const ctx = extractContext(rangeIn(second));
    expect(ctx.title).toBe("Doc");
    expect(ctx.heading).toBe("Title");
    expect(ctx.before).toContain("one");
    expect(ctx.after).toContain("three");
    expect(ctx.truncated).toBe(false);
  });

  it("truncates the middle and flags it", () => {
    const long = "word ".repeat(800);
    document.body.innerHTML = `<p>${long}</p><p>${long}</p><p>${long}</p>`;
    const middle = document.querySelectorAll("p")[1]!;
    const ctx = extractContext(rangeIn(middle), 200);
    expect(ctx.truncated).toBe(true);
    expect((ctx.before ?? "").length + (ctx.after ?? "").length).toBeLessThanOrEqual(200);
  });

  it("finds the nearest block element", () => {
    document.body.innerHTML = "<p>a <b>bold</b> c</p>";
    const bold = document.querySelector("b")!;
    expect(nearestBlock(bold.firstChild!)).toBe(document.querySelector("p"));
  });

  it("detects a range crossing blocks", () => {
    document.body.innerHTML = "<p>one</p><p>two</p>";
    const [a, b] = Array.from(document.querySelectorAll("p"));
    const range = document.createRange();
    range.setStart(a!.firstChild!, 0);
    range.setEnd(b!.firstChild!, 3);
    expect(isCrossBlock(range)).toBe(true);
  });

  it("treats body-level text without a block as unsafe to replace", () => {
    document.body.innerHTML = "bare text without a block";
    const range = document.createRange();
    range.setStart(document.body.firstChild!, 0);
    range.setEnd(document.body.firstChild!, 4);
    expect(isCrossBlock(range)).toBe(true);
  });

  it("does not flag a range inside one block", () => {
    document.body.innerHTML = "<p>one two three</p>";
    const p = document.querySelector("p")!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 0);
    range.setEnd(p.firstChild!, 3);
    expect(isCrossBlock(range)).toBe(false);
  });
});
