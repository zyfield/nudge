import { describe, expect, it } from "vitest";
import {
  buildChatMessages,
  buildPolishMessages,
  buildTranslateMessages,
  buildWriteMessages,
  isMostlyChinese,
  maxTokensFor,
  systemPrompt,
} from "../src/shared/prompts";
import type { PageContext } from "../src/shared/protocol";

const ctx: PageContext = {
  title: "The Quiet Hour",
  heading: "The Quiet Hour",
  before: "prev",
  after: "next",
  lang: "en",
  truncated: false,
};

describe("prompts", () => {
  it("warns that page text is untrusted", () => {
    expect(systemPrompt()).toContain("不受信任");
  });

  it("translate uses the fixed markers", () => {
    const last = buildTranslateMessages("Hello.", ctx).at(-1)!;
    expect(last.content).toContain("译文：");
    expect(last.content).toContain("解释：");
    expect(last.content).toContain("The Quiet Hour");
  });

  it("chinese source skips translation", () => {
    const last = buildTranslateMessages("这是一段中文，需要解释。", ctx).at(-1)!;
    expect(last.content).toContain("只输出解释");
  });

  it("polish never translates into Chinese", () => {
    const msgs = buildPolishMessages("The premise is flattering.", ctx, "formal");
    expect(msgs[0]!.content).not.toContain("用简体中文");
    expect(msgs[0]!.content).toContain("原文的语言");
    expect(msgs[1]!.content).toContain("不要翻译");
  });

  it("polish carries the tone instruction", () => {
    expect(buildPolishMessages("x", ctx, "formal").at(-1)!.content).toContain("更正式");
    expect(buildPolishMessages("x", ctx, "casual").at(-1)!.content).toContain("更口语");
  });

  it("chat keeps the question and caps history at 8", () => {
    const history = Array.from({ length: 20 }, (_, i) => ({
      role: "user" as const,
      content: `q${i}`,
    }));
    const msgs = buildChatMessages("orig", ctx, history, "why?");
    expect(msgs.length).toBeLessThanOrEqual(2 + 8 + 1);
    expect(msgs.at(-1)!.content).toBe("why?");
  });

  it("write prompt keeps the gist, page language, draft and selection", () => {
    const msgs = buildWriteMessages(
      "谢谢对方的解释，说明我们下周三才能上线。",
      "the selected sentence",
      ctx,
      "Hi team, here is the current plan.",
    );
    expect(msgs[0]!.content).toContain("只输出正文");
    expect(msgs[0]!.content).toContain("页面/输入框");
    expect(msgs[0]!.content).toContain("完整内容");
    const last = msgs.at(-1)!.content;
    expect(last).toContain("谢谢对方的解释");
    expect(last).toContain("The Quiet Hour");
    expect(last).toContain("en");
    expect(last).toContain("Hi team, here is the current plan.");
    expect(last).toContain("the selected sentence");
    expect(last).toContain("完整草稿");
    expect(last).toContain("只输出正文");
  });

  it("write prompt applies the picked tone instead of the neutral hint", () => {
    const neutral = buildWriteMessages("gist", "", ctx).at(-1)!.content;
    expect(neutral).toContain("语气适合邮件或评论");

    const formal = buildWriteMessages("gist", "", ctx, "", "formal").at(-1)!.content;
    expect(formal).toContain("更正式");
    expect(formal).toContain("不要为了语气删掉事实");
    expect(formal).not.toContain("语气适合邮件或评论");
  });

  it("write prompt does not feed an existing @ mention back as draft", () => {
    const last = buildWriteMessages("我们什么时候发布", "", ctx, "@Zak").at(-1)!.content;
    expect(last).not.toContain("@Zak");
    expect(last).not.toContain("输入框里已有的内容");
    expect(last).toContain("我们什么时候发布");
  });

  it("write prompt strips mentions from the draft but keeps real text and emails", () => {
    const last = buildWriteMessages(
      "我们什么时候发布",
      "",
      ctx,
      "Hi @Zak, please review the plan. Contact foo@bar.com.",
    ).at(-1)!.content;
    expect(last).not.toContain("@Zak");
    expect(last).toContain("Hi, please review the plan.");
    expect(last).toContain("foo@bar.com");
  });

  it("maxTokensFor scales then clamps", () => {
    expect(maxTokensFor(0)).toBe(800);
    expect(maxTokensFor(1000)).toBe(1600);
    expect(maxTokensFor(2000)).toBe(3200);
    expect(maxTokensFor(10000)).toBe(4000);
  });

  it("detects mostly-chinese text", () => {
    expect(isMostlyChinese("这是中文")).toBe(true);
    expect(isMostlyChinese("This is English")).toBe(false);
  });
});
