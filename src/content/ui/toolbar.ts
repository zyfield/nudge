import { toolbarPlacement, TOOLBAR_H, TOOLBAR_W, type Placement } from "../position";
import { el, icon, PATHS } from "./host";

export type ToolbarCaps = { canPolish: boolean };

export type ToolbarHandlers = {
  onTranslate(): void;
  onPolish(): void;
  onMore(anchor: DOMRect): void;
};

export class Toolbar {
  readonly el: HTMLDivElement;
  private readonly translateBtn: HTMLButtonElement;
  private readonly polishBtn: HTMLButtonElement;
  private readonly moreBtn: HTMLButtonElement;
  private tip: HTMLDivElement | null = null;
  private tipTimer: number | undefined;
  private placement: Placement | null = null;

  constructor(handlers: ToolbarHandlers) {
    this.el = el("div", "toolbar");
    this.el.setAttribute("role", "toolbar");
    // The host element is alive from page load; keep the toolbar invisible
    // until a selection actually asks for it.
    this.el.style.display = "none";

    this.translateBtn = this.button("翻译并解释", icon(PATHS.languages), handlers.onTranslate);
    this.polishBtn = this.button("润色并替换", icon(PATHS.wand), handlers.onPolish);
    this.moreBtn = this.button("更多", icon(PATHS.ellipsis), () => {
      const rect = this.moreBtn.getBoundingClientRect();
      handlers.onMore(rect);
    });

    const sep = el("div", "tsep");
    this.el.append(this.translateBtn, this.polishBtn, sep, this.moreBtn);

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
    this.polishBtn.disabled = !caps.canPolish;
    this.polishBtn.title = caps.canPolish ? "" : "选区太长，只支持翻译";
    const placement = toolbarPlacement(rect, window.innerWidth, window.innerHeight);
    this.placement = placement;
    this.el.style.left = `${placement.x}px`;
    this.el.style.top = `${placement.y}px`;
    this.el.style.display = "inline-flex";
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
    return { x: this.placement.x, y: this.placement.y, w: TOOLBAR_W, h: TOOLBAR_H };
  }

  contains(node: Node | null): boolean {
    return node !== null && this.el.contains(node);
  }
}
