import { describe, expect, it } from "vitest";
import { SectionSplitter } from "../src/content/stream-parse";

describe("SectionSplitter", () => {
  it("splits on the marker once it arrives", () => {
    const s = new SectionSplitter();
    s.push("译文：你好");
    expect(s.translation).toBe("你好");
    s.push("世界");
    expect(s.translation).toBe("你好世界");
    expect(s.explanation).toBe("");
  });

  it("reclassifies a marker split across chunks", () => {
    const s = new SectionSplitter();
    s.push("译文：好的。解");
    expect(s.translation).toBe("好的。解");
    s.push("释：它在说……");
    expect(s.translation).toBe("好的。");
    expect(s.explanation).toBe("它在说……");
  });

  it("falls back to translation-only when the marker never comes", () => {
    const s = new SectionSplitter();
    s.push("没有分隔符的整段文字");
    expect(s.translation).toBe("没有分隔符的整段文字");
    expect(s.explanation).toBe("");
  });

  it("handles a reply that starts with the explanation", () => {
    const s = new SectionSplitter();
    s.push("解释：这段在举例。");
    expect(s.translation).toBe("");
    expect(s.explanation).toBe("这段在举例。");
  });
});
