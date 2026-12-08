import { describe, expect, it, vi } from "vitest";
import { Toolbar } from "../src/content/ui/toolbar";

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

function make(): Toolbar {
  const toolbar = new Toolbar({ onTranslate: vi.fn(), onPolish: vi.fn(), onWrite: vi.fn() });
  document.body.append(toolbar.el);
  return toolbar;
}

const buttons = (toolbar: Toolbar): HTMLButtonElement[] =>
  Array.from(toolbar.el.querySelectorAll<HTMLButtonElement>(".tbtn"));

describe("Toolbar", () => {
  it("starts hidden so a fresh page load shows nothing", () => {
    const toolbar = make();
    expect(toolbar.el.style.display).toBe("none");
    expect(toolbar.visible).toBe(false);
  });

  it("has translate, polish and write — no 「更多」", () => {
    const toolbar = make();
    expect(buttons(toolbar)).toHaveLength(3);
    expect(buttons(toolbar).map((b) => b.getAttribute("aria-label"))).toEqual([
      "翻译并解释",
      "润色并替换",
      "帮我写",
    ]);
    expect(toolbar.el.querySelector('[aria-label="更多"]')).toBeNull();
    expect(toolbar.el.querySelector(".tsep")).toBeNull();
  });

  it("shows only translate on a read-only selection", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: false, hasSelection: true, canPolish: true });
    const [translate, polish, write] = buttons(toolbar);
    expect(translate!.hidden).toBe(false);
    expect(polish!.hidden).toBe(true);
    expect(write!.hidden).toBe(true);
    expect(toolbar.visible).toBe(true);
  });

  it("shows all three in an editable field with a selection", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: true, hasSelection: true, canPolish: true });
    const [translate, polish, write] = buttons(toolbar);
    expect(translate!.hidden).toBe(false);
    expect(polish!.hidden).toBe(false);
    expect(write!.hidden).toBe(false);
    expect(polish!.disabled).toBe(false);
  });

  it("shows only write for a collapsed caret in an editable field", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: true, hasSelection: false, canPolish: false });
    const [translate, polish, write] = buttons(toolbar);
    expect(translate!.hidden).toBe(true);
    expect(polish!.hidden).toBe(true);
    expect(write!.hidden).toBe(false);
  });

  it("puts the caret toolbar under the caret line", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: true, hasSelection: false, canPolish: false });
    expect(toolbar.anchor).toEqual({ x: 182, y: 128, w: 36, h: 36 });
  });

  it("disables polish when the editable selection is too long", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: true, hasSelection: true, canPolish: false });
    const polish = buttons(toolbar)[1]!;
    const write = buttons(toolbar)[2]!;
    expect(polish.disabled).toBe(true);
    expect(polish.title).toBe("选区太长，只支持翻译");
    expect(write.hidden).toBe(false);
  });

  it("hides and hides again", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: true, hasSelection: true, canPolish: true });
    expect(toolbar.visible).toBe(true);
    toolbar.hide();
    expect(toolbar.visible).toBe(false);
    expect(toolbar.anchor).toBeNull();
  });
});
