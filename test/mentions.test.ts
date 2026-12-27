import { describe, expect, it } from "vitest";
import { stripMentions, stripRepeatedMentions } from "../src/shared/mentions";

describe("mention-aware draft text", () => {
  it("removes @ mentions but leaves email addresses alone", () => {
    expect(stripMentions("@Zak")).toBe("");
    expect(stripMentions("@Zak @Alice")).toBe("");
    expect(stripMentions("Hi @Zak, when is the release? cc @张三 and foo@bar.com")).toBe(
      "Hi, when is the release? cc and foo@bar.com",
    );
  });

  it("removes only mentions already present in the field from generated text", () => {
    expect(stripRepeatedMentions("@Zak When are we releasing?", "@Zak")).toBe(
      "When are we releasing?",
    );
    expect(stripRepeatedMentions("@Zak @Zak When are we releasing?", "@Zak")).toBe(
      "When are we releasing?",
    );
    expect(stripRepeatedMentions("@Alice When are we releasing?", "@Zak")).toBe(
      "@Alice When are we releasing?",
    );
    expect(stripRepeatedMentions("When are we releasing?", "@Zak")).toBe(
      "When are we releasing?",
    );
  });
});
