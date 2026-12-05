import { describe, expect, it, vi } from "vitest";
import { Toolbar } from "../src/content/ui/toolbar";

function make(): Toolbar {
  return new Toolbar({
    onTranslate: vi.fn(),
    onPolish: vi.fn(),
    onMore: vi.fn(),
  });
}

describe("Toolbar", () => {
  it("starts hidden so a fresh page load shows nothing", () => {
    const toolbar = make();
    document.body.append(toolbar.el);
    expect(toolbar.el.style.display).toBe("none");
    expect(toolbar.visible).toBe(false);
  });

  it("shows and hides", () => {
    const toolbar = make();
    document.body.append(toolbar.el);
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
    toolbar.show(rect, { canPolish: true });
    expect(toolbar.visible).toBe(true);
    toolbar.hide();
    expect(toolbar.visible).toBe(false);
  });
});
