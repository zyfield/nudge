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
  const toolbar = new Toolbar({ onTranslate: vi.fn(), onPolish: vi.fn() });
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

  it("has only translate and polish — no 「更多」", () => {
    const toolbar = make();
    expect(buttons(toolbar)).toHaveLength(2);
    expect(toolbar.el.querySelector('[aria-label="更多"]')).toBeNull();
    expect(toolbar.el.querySelector(".tsep")).toBeNull();
  });

  it("shows only translate on a read-only selection", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: false, canPolish: true });
    const [translate, polish] = buttons(toolbar);
    expect(translate!.hidden).toBe(false);
    expect(polish!.hidden).toBe(true);
    expect(toolbar.visible).toBe(true);
  });

  it("shows translate and polish in an editable field", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: true, canPolish: true });
    const [translate, polish] = buttons(toolbar);
    expect(translate!.hidden).toBe(false);
    expect(polish!.hidden).toBe(false);
    expect(polish!.disabled).toBe(false);
  });

  it("disables polish when the editable selection is too long", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: true, canPolish: false });
    const polish = buttons(toolbar)[1]!;
    expect(polish.disabled).toBe(true);
    expect(polish.title).toBe("选区太长，只支持翻译");
  });

  it("hides and hides again", () => {
    const toolbar = make();
    toolbar.show(rect, { editable: true, canPolish: true });
    expect(toolbar.visible).toBe(true);
    toolbar.hide();
    expect(toolbar.visible).toBe(false);
    expect(toolbar.anchor).toBeNull();
  });
});
