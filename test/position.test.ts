import { describe, expect, it } from "vitest";
import { cardPlacement, toolbarPlacement } from "../src/content/position";

function rect(x: number, y: number, w: number, h: number): DOMRect {
  return {
    x,
    y,
    left: x,
    top: y,
    width: w,
    height: h,
    right: x + w,
    bottom: y + h,
    toJSON: () => ({}),
  } as DOMRect;
}

describe("toolbarPlacement", () => {
  it("places the toolbar 8px under a selection with room", () => {
    const p = toolbarPlacement(rect(100, 100, 200, 20), 1200, 800, 107);
    expect(p).toEqual({ x: 146, y: 128, side: "below" });
  });

  it("centers a narrow toolbar (translate only) on the selection", () => {
    const p = toolbarPlacement(rect(100, 100, 200, 20), 1200, 800, 36);
    expect(p).toEqual({ x: 182, y: 128, side: "below" });
  });

  it("flips above when the bottom is tight", () => {
    expect(toolbarPlacement(rect(100, 760, 200, 20), 1200, 800).side).toBe("above");
  });

  it("clamps to the right edge", () => {
    const p = toolbarPlacement(rect(1100, 100, 60, 20), 1200, 800, 68);
    expect(p.x + 68).toBeLessThanOrEqual(1192);
  });

  it("clamps to the left edge", () => {
    const p = toolbarPlacement(rect(2, 100, 20, 20), 1200, 800);
    expect(p.x).toBeGreaterThanOrEqual(8);
  });

  it("prefers above for a caret so it does not cover the next line", () => {
    const p = toolbarPlacement(rect(100, 100, 0, 20), 1200, 800, 36, true);
    expect(p).toEqual({ x: 82, y: 56, side: "above" });
  });

  it("falls back below for a caret at the top edge", () => {
    const p = toolbarPlacement(rect(100, 10, 0, 20), 1200, 800, 36, true);
    expect(p.side).toBe("below");
  });
});

describe("cardPlacement", () => {
  it("sits 14px under the toolbar", () => {
    const c = cardPlacement(
      rect(100, 100, 200, 20),
      { x: 146, y: 128, w: 107, h: 36 },
      { w: 404, h: 300 },
      1200,
      800,
    );
    expect(c.y).toBe(178);
    expect(c.side).toBe("below");
  });

  it("flips above the toolbar when there is no room below", () => {
    const c = cardPlacement(
      rect(100, 700, 200, 20),
      { x: 146, y: 728, w: 107, h: 36 },
      { w: 404, h: 300 },
      1200,
      800,
    );
    expect(c.side).toBe("above");
  });
});
