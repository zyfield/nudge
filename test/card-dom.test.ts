import { describe, expect, it, vi } from "vitest";
import { Card } from "../src/content/ui/card";

const rect = {
  x: 100,
  y: 100,
  left: 100,
  top: 100,
  right: 300,
  bottom: 120,
  width: 200,
  height: 20,
  toJSON: () => ({}),
} as DOMRect;

const anchor = { x: 146, y: 128, w: 107, h: 36 };

function makeCard() {
  const handlers = {
    onClose: vi.fn(),
    onSubmit: vi.fn(),
    onTone: vi.fn(),
    onReplace: vi.fn(),
    onRetry: vi.fn(),
    onOpenOptions: vi.fn(),
    onWriteSubmit: vi.fn(),
    onWriteTone: vi.fn(),
    onInsertWrite: vi.fn(),
  };
  const card = new Card(handlers);
  document.body.append(card.el);
  return { card, handlers };
}

const button = (card: Card, label: string): HTMLButtonElement | undefined =>
  Array.from(card.el.querySelectorAll<HTMLButtonElement>(".card-ft .btn")).find(
    (node) => node.textContent === label,
  );

const chip = (card: Card, label: string): HTMLButtonElement =>
  Array.from(card.el.querySelectorAll<HTMLButtonElement>(".chip")).find(
    (node) => node.textContent === label,
  )!;

const pressed = (card: Card, label: string): string | null =>
  chip(card, label).getAttribute("aria-pressed");

describe("Card polish rendering", () => {
  it("shows the selected source text in the 原文 block", () => {
    const { card } = makeCard();
    card.open("polish", "original text", rect, anchor);
    expect(card.el.querySelector(".orig")?.textContent).toBe("original text");

    card.feed("改写后的文字");
    expect(card.el.querySelector(".orig")?.textContent).toBe("original text");
  });

  it("shows the rewritten text after streaming", () => {
    const { card } = makeCard();
    card.open("polish", "original text", rect, anchor);
    card.feed("改写后的文字");
    expect(card.el.textContent).toContain("改写后的文字");
    expect(card.el.querySelector(".skeleton")).toBeNull();
  });

  it("keeps the tone chips visible while streaming", () => {
    const { card } = makeCard();
    card.open("polish", "original text", rect, anchor);
    card.feed("改写");
    expect(card.el.querySelectorAll(".chip")).toHaveLength(4);
  });
});

describe("Card chat state", () => {
  it("does not leak the chat flag into the next card", () => {
    const { card } = makeCard();
    card.open("translate", "quote", rect, anchor);
    card.startChatAnswer("why?");
    card.feed("answer");
    card.close();

    card.open("translate", "quote", rect, anchor);
    card.feed("译文：你好");
    expect(card.el.textContent).toContain("你好");
    expect(card.el.querySelector(".skeleton")).toBeNull();
  });
});

describe("Card write mode", () => {
  it("opens a multi-line gist form and emits the gist on confirm", () => {
    const { card, handlers } = makeCard();
    card.open("write", "", rect, anchor);

    const area = card.el.querySelector<HTMLTextAreaElement>(".write-input");
    expect(area).toBeTruthy();
    const generate = button(card, "生成")!;
    expect(generate.disabled).toBe(true);

    area!.value = "谢谢对方的解释，说明我们下周三才能上线。";
    area!.dispatchEvent(new Event("input", { bubbles: true }));
    expect(generate.disabled).toBe(false);

    generate.click();
    expect(handlers.onWriteSubmit).toHaveBeenCalledWith(
      "谢谢对方的解释，说明我们下周三才能上线。",
      null,
    );
  });

  it("streams a draft and enables insert only after a clean finish", () => {
    const { card, handlers } = makeCard();
    card.open("write", "", rect, anchor);
    card.startWriteAnswer("gist");
    card.feed("Dear team,");

    const insert = button(card, "插入")!;
    expect(insert.disabled).toBe(true);
    expect(card.el.textContent).toContain("Dear team,");

    card.finish("stop");
    expect(button(card, "插入")!.disabled).toBe(false);
    button(card, "插入")!.click();
    expect(handlers.onInsertWrite).toHaveBeenCalledOnce();
    expect(card.resultText).toBe("Dear team,");
  });

  it("disables insert when the answer was truncated", () => {
    const { card } = makeCard();
    card.open("write", "", rect, anchor);
    card.startWriteAnswer("gist");
    card.feed("part");
    card.finish("length");
    expect(button(card, "插入")!.disabled).toBe(true);
  });

  it("mentions the selection in the header when there is one", () => {
    const { card } = makeCard();
    card.open("write", "selected words", rect, anchor);
    expect(card.el.textContent).toContain("替换选中的文字");
  });

  it("prefills the selection as editable content and labels the action replace", () => {
    const { card, handlers } = makeCard();
    card.open("write", "selected words", rect, anchor);

    const area = card.el.querySelector<HTMLTextAreaElement>(".write-input")!;
    expect(area.value).toBe("selected words");
    const generate = button(card, "生成")!;
    expect(generate.disabled).toBe(false);

    area.value = "edited words";
    area.dispatchEvent(new Event("input", { bubbles: true }));
    generate.click();
    expect(handlers.onWriteSubmit).toHaveBeenCalledWith("edited words", null);
  });

  it("offers the tone chips on the form and sends the picked tone", () => {
    const { card, handlers } = makeCard();
    card.open("write", "", rect, anchor);
    expect(card.el.querySelectorAll(".chip")).toHaveLength(4);

    chip(card, "更正式").click();
    expect(pressed(card, "更正式")).toBe("true");

    const area = card.el.querySelector<HTMLTextAreaElement>(".write-input")!;
    area.value = "gist";
    area.dispatchEvent(new Event("input", { bubbles: true }));
    button(card, "生成")!.click();
    expect(handlers.onWriteSubmit).toHaveBeenCalledWith("gist", "formal");
  });

  it("lets a second tap clear the tone before generating", () => {
    const { card, handlers } = makeCard();
    card.open("write", "", rect, anchor);

    chip(card, "更正式").click();
    chip(card, "更正式").click();
    expect(pressed(card, "更正式")).toBe("false");

    const area = card.el.querySelector<HTMLTextAreaElement>(".write-input")!;
    area.value = "gist";
    area.dispatchEvent(new Event("input", { bubbles: true }));
    button(card, "生成")!.click();
    expect(handlers.onWriteSubmit).toHaveBeenCalledWith("gist", null);
  });

  it("keeps the chips on the draft and rewrites in place on a pick", () => {
    const { card, handlers } = makeCard();
    card.open("write", "selected", rect, anchor);
    card.startWriteAnswer("gist", "formal");
    card.feed("Draft");

    expect(card.el.querySelectorAll(".chip")).toHaveLength(4);
    expect(pressed(card, "更正式")).toBe("true");
    expect(card.el.textContent).toContain("Draft");

    chip(card, "更口语").click();
    expect(handlers.onWriteTone).toHaveBeenCalledWith("casual");
    expect(pressed(card, "更口语")).toBe("true");
    expect(pressed(card, "更正式")).toBe("false");

    chip(card, "更口语").click();
    expect(handlers.onWriteTone).toHaveBeenLastCalledWith(null);
  });

  it("labels the result action replace when there was a selection", () => {
    const { card } = makeCard();
    card.open("write", "selected words", rect, anchor);
    card.startWriteAnswer("gist");
    card.feed("Draft");
    card.finish("stop");
    expect(button(card, "替换")).toBeTruthy();
    expect(button(card, "插入")).toBeUndefined();
  });

  it("has no hint line under any mode", () => {
    const { card } = makeCard();
    for (const mode of ["translate", "polish", "write"] as const) {
      card.open(mode, "quote", rect, anchor);
      expect(card.el.querySelector(".hint")).toBeNull();
    }
  });
});
