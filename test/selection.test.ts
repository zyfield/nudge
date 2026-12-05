import { describe, expect, it } from "vitest";
import { isEditable, isSelectable } from "../src/content/selection";

describe("isSelectable", () => {
  it("rejects empty and one-character selections", () => {
    expect(isSelectable("")).toBe(false);
    expect(isSelectable("a")).toBe(false);
    expect(isSelectable("  a  ")).toBe(false);
    expect(isSelectable("ab")).toBe(true);
  });
});

describe("isEditable", () => {
  it("treats inputs and contenteditable as not selectable", () => {
    document.body.innerHTML = '<input><div contenteditable="true">x</div><p>y</p>';
    expect(isEditable(document.querySelector("input"))).toBe(true);
    expect(isEditable(document.querySelector("div"))).toBe(true);
    expect(isEditable(document.querySelector("p"))).toBe(false);
  });
});
