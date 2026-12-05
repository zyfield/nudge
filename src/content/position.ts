export type Placement = { x: number; y: number; side: "below" | "above" };

/** Fallback width: three 30px buttons, 2px gaps, 3px padding on each side. */
export const TOOLBAR_W = 100;
export const TOOLBAR_H = 36;
const TOOLBAR_GAP = 8;
const CARD_GAP = 14;
const EDGE = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export function toolbarPlacement(
  rect: DOMRect,
  viewportWidth: number,
  viewportHeight: number,
  width: number = TOOLBAR_W,
  preferAbove = false,
): Placement {
  const x = clamp(
    Math.floor(rect.left + rect.width / 2 - width / 2),
    EDGE,
    viewportWidth - width - EDGE,
  );
  if (!preferAbove) {
    const below = rect.bottom + TOOLBAR_GAP;
    if (below + TOOLBAR_H <= viewportHeight - EDGE) {
      return { x, y: below, side: "below" };
    }
  }
  const above = rect.top - TOOLBAR_GAP - TOOLBAR_H;
  if (above >= EDGE) {
    return { x, y: above, side: "above" };
  }
  return {
    x,
    y: Math.max(EDGE, Math.min(rect.bottom + TOOLBAR_GAP, viewportHeight - TOOLBAR_H - EDGE)),
    side: "below",
  };
}

export function cardPlacement(
  rect: DOMRect,
  toolbar: { x: number; y: number; w: number; h: number },
  size: { w: number; h: number },
  viewportWidth: number,
  viewportHeight: number,
): Placement {
  const x = clamp(toolbar.x, EDGE, viewportWidth - size.w - EDGE);
  const below = toolbar.y + toolbar.h + CARD_GAP;
  if (below + size.h <= viewportHeight - EDGE) {
    return { x, y: below, side: "below" };
  }
  const above = toolbar.y - CARD_GAP - size.h;
  if (above >= EDGE) {
    return { x, y: above, side: "above" };
  }
  return { x, y: Math.max(EDGE, viewportHeight - size.h - EDGE), side: "below" };
}
