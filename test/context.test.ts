import { afterEach, describe, expect, it } from "vitest";
import { detectLanguage, extractContext, isCrossBlock, nearestBlock } from "../src/content/context";

function rangeIn(node: Node): Range {
  const range = document.createRange();
  range.selectNodeContents(node);
  return range;
}

describe("context", () => {
  afterEach(() => {
    document.documentElement.lang = "";
    document.title = "";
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

  it("reads the language of the text, not the interface's declared tag", () => {
    // Azure DevOps localizes its UI: a zh-CN document around English comments.
    document.documentElement.lang = "zh-CN";
    document.title = "Pull request 100521: Support the workspace dropdown";
    document.body.innerHTML =
      "<p>Add the callback to the provider and update the page hash.</p><p>Done.</p>";
    const ctx = extractContext(rangeIn(document.querySelector("p")!));
    expect(ctx.lang).toBe("en");
  });

  it("detects Chinese text on a page declared English", () => {
    document.documentElement.lang = "en";
    document.body.innerHTML = "<p>注意力经济的麻烦，不在于它让我们能看的东西太少。</p>";
    const ctx = extractContext(rangeIn(document.querySelector("p")!));
    expect(ctx.lang).toBe("zh");
  });

  it("lets the field's own text decide the language", () => {
    document.documentElement.lang = "zh-CN";
    document.body.innerHTML = "<p>页面上只有这一小段中文。</p>";
    const ctx = extractContext(
      rangeIn(document.querySelector("p")!),
      undefined,
      "Hi team, here is the current plan for the release.",
    );
    expect(ctx.lang).toBe("en");
  });

  it("keeps the declared tag when the sample is too short to tell", () => {
    document.documentElement.lang = "de";
    document.body.innerHTML = "<p>Hi</p>";
    expect(extractContext(rangeIn(document.querySelector("p")!)).lang).toBe("de");
  });

  it("keeps a declared language that matches the text", () => {
    document.documentElement.lang = "fr";
    document.title = "Réunion de l'équipe";
    document.body.innerHTML = "<p>La réunion de l'équipe est reportée à la semaine prochaine.</p>";
    expect(extractContext(rangeIn(document.querySelector("p")!)).lang).toBe("fr");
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

describe("detectLanguage", () => {
  it("recognises Korean and Japanese samples", () => {
    expect(detectLanguage("회의는 다음 주로 연기되었습니다", "en")).toBe("ko");
    expect(detectLanguage("会議は来週に延期されました", "en")).toBe("ja");
  });

  it("falls back to the declared tag when the sample has no letters", () => {
    expect(detectLanguage("123 456", "en")).toBe("en");
    expect(detectLanguage("", undefined)).toBeUndefined();
  });

  it("trusts the text over a declared language that does not fit it", () => {
    expect(detectLanguage("The release slips to next Wednesday.", "zh-CN")).toBe("en");
    expect(detectLanguage("这个改动看过了，可以合并。", "en")).toBe("zh");
  });

  it("does not flip languages on one stray character", () => {
    // Quotes often carry a single の or a CJK word without changing the text's language.
    expect(detectLanguage("The label reads の in the design doc and that is all.", "en")).toBe("en");
    expect(detectLanguage("Le libellé の est dans le document, rien de plus.", "fr")).toBe("fr");
  });
});
