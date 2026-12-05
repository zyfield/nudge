import { toolbarPlacement, TOOLBAR_H, TOOLBAR_W, type Placement } from "../position";
import { el, icon, PATHS } from "./host";

export type ToolbarCaps = {
  /** Text the user can edit and we can write back into. */
  editable: boolean;
  /** There is selected text to translate or polish. */
  hasSelection: boolean;
  /** Selection short enough for the model to see all of it. */
  canPolish: boolean;
};

export type ToolbarHandlers = {
  onTranslate(): void;
  onPolish(): void;
  onWrite(): void;
};

export class Toolbar {
  readonly el: HTMLDivElement;
  private readonly translateBtn: HTMLButtonElement;
  private readonly polishBtn: HTMLButtonElement;
  private readonly writeBtn: HTMLButtonElement;
  private tip: HTMLDivElement | null = null;
  private tipTimer: number | undefined;
  private placement: Placement | null = null;
  private width = TOOLBAR_W;

  constructor(handlers: ToolbarHandlers) {
    this.el = el("div", "toolbar");
    this.el.setAttribute("role", "toolbar");
    // The host element is alive from page load; keep the toolbar invisible
    // until a selection actually asks for it.
    this.el.style.display = "none";

    this.translateBtn = this.button("翻译并解释", icon(PATHS.languages), handlers.onTranslate);
    this.polishBtn = this.button("润色并替换", icon(PATHS.wand), handlers.onPolish);
    this.writeBtn = this.button("帮我写", icon(PATHS.pen), handlers.onWrite);

    this.el.append(this.translateBtn, this.polishBtn, this.writeBtn);

    this.el.addEventListener("mouseover", (event) => {
      const button = (event.target as HTMLElement).closest(".tbtn");
      if (!button) return;
      this.scheduleTip(button as HTMLButtonElement);
    });
    this.el.addEventListener("mouseout", () => this.hideTip());
  }

  private button(label: string, glyph: SVGSVGElement, onClick: () => void): HTMLButtonElement {
    const button = el("button", "tbtn");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.append(glyph);
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onClick();
    });
    return button;
  }

  private scheduleTip(button: HTMLButtonElement): void {
    this.hideTip();
    const label = button.getAttribute("aria-label");
    if (!label || button.disabled) return;
    this.tipTimer = window.setTimeout(() => {
      const rect = button.getBoundingClientRect();
      const tip = el("div", "tip", label);
      tip.style.left = `${rect.left + rect.width / 2}px`;
      tip.style.top = `${rect.top - 6}px`;
      this.el.parentElement?.append(tip);
      this.tip = tip;
    }, 300);
  }

  private hideTip(): void {
    if (this.tipTimer !== undefined) window.clearTimeout(this.tipTimer);
    this.tipTimer = undefined;
    this.tip?.remove();
    this.tip = null;
  }

  show(rect: DOMRect, caps: ToolbarCaps): void {
    this.hideTip();
    // Polish only exists where a rewrite can be written back: inputs,
    // textareas and contenteditable. Read-only pages get translation alone.
    this.translateBtn.hidden = !caps.hasSelection;
    this.polishBtn.hidden = !caps.editable || !caps.hasSelection;
    this.writeBtn.hidden = !caps.editable;
    this.polishBtn.disabled = !caps.canPolish;
    this.polishBtn.title = caps.canPolish ? "" : "选区太长，只支持翻译";

    this.el.style.display = "inline-flex";
    const visible =
      (this.translateBtn.hidden ? 0 : 1) +
      (this.polishBtn.hidden ? 0 : 1) +
      (this.writeBtn.hidden ? 0 : 1);
    this.width = this.el.offsetWidth || Math.max(1, visible) * 32 + 4;
    // A caret has no selection to sit under; above the line keeps the toolbar
    // from covering the text the user is about to type.
    const preferAbove = caps.editable && !caps.hasSelection;
    const placement = toolbarPlacement(
      rect,
      window.innerWidth,
      window.innerHeight,
      this.width,
      preferAbove,
    );
    this.placement = placement;
    this.el.style.left = `${placement.x}px`;
    this.el.style.top = `${placement.y}px`;
  }

  hide(): void {
    this.hideTip();
    this.el.style.display = "none";
    this.placement = null;
  }

  get visible(): boolean {
    return this.el.style.display !== "none" && this.el.isConnected;
  }

  get anchor(): { x: number; y: number; w: number; h: number } | null {
    if (!this.placement) return null;
    return { x: this.placement.x, y: this.placement.y, w: this.width, h: TOOLBAR_H };
  }

  contains(node: Node | null): boolean {
    return node !== null && this.el.contains(node);
  }
}
