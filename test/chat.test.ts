import { describe, expect, it } from "vitest";
import { ChatSession } from "../src/content/chat-session";

describe("ChatSession", () => {
  it("keeps only the last 8 messages", () => {
    const s = new ChatSession();
    for (let i = 0; i < 20; i++) s.append("user", `q${i}`);
    expect(s.history()).toHaveLength(8);
    expect(s.history().at(-1)!.content).toBe("q19");
  });

  it("appends the answer after the question", () => {
    const s = new ChatSession();
    s.append("user", "why?");
    s.append("assistant", "because");
    expect(s.history().map((t) => t.role)).toEqual(["user", "assistant"]);
  });

  it("resets", () => {
    const s = new ChatSession();
    s.append("user", "q");
    s.reset();
    expect(s.history()).toHaveLength(0);
  });
});
