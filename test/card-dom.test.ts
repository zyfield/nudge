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

function makeCard(): Card {
  const card = new Card({
    onClose: vi.fn(),
    onSubmit: vi.fn(),
    onTone: vi.fn(),
    onReplace: vi.fn(),
    onRetry: vi.fn(),
    onOpenOptions: vi.fn(),
    onCopy: vi.fn(),
  });
  document.body.append(card.el);
  return card;
}

describe("Card polish rendering", () => {
  it("shows the rewritten text after streaming", () => {
    const card = makeCard();
    card.open("polish", "original text", rect, anchor);
    card.feed("改写后的文字");
    expect(card.el.textContent).toContain("改写后的文字");
    expect(card.el.querySelector(".skeleton")).toBeNull();
  });

  it("keeps the tone chips visible while streaming", () => {
    const card = makeCard();
    card.open("polish", "original text", rect, anchor);
    card.feed("改写");
    expect(card.el.querySelectorAll(".chip")).toHaveLength(4);
  });
});

describe("Card chat state", () => {
  it("does not leak the chat flag into the next card", () => {
    const card = makeCard();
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
