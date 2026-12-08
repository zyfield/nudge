import { el } from "./host";

const LIFETIME_MS = 30_000;
const NOTICE_MS = 4_000;

/**
 * The undo chip shown after a replacement. It disappears after 30 seconds
 * or on the first click anywhere else on the page, whichever comes first;
 * once gone, the change can no longer be undone.
 */
export class Toast {
  private node: HTMLDivElement | null = null;
  private timer: number | undefined;
  private onOutsideClick = (event: Event): void => {
    if (this.node && event.composedPath().includes(this.node)) return;
    this.dismiss();
  };
  private onInput = (): void => {
    // Editing after the change makes "undo" unsafe, especially for a rich
    // editor whose undo stack may swallow later keystrokes too.
    this.dismiss();
  };

  show(root: ShadowRoot, rect: DOMRect, onUndo: () => void, label = "已替换"): void {
    this.dismiss();

    const node = el("div", "toast");
    const labelNode = el("span", undefined, label);
    const undo = el("button", undefined, "撤回");
    undo.type = "button";
    undo.addEventListener("click", () => {
      onUndo();
      this.dismiss();
    });
    node.append(labelNode, undo);

    this.place(node, root, rect);
    this.node = node;

    this.timer = window.setTimeout(() => this.dismiss(), LIFETIME_MS);
    document.addEventListener("pointerdown", this.onOutsideClick, true);
    document.addEventListener("input", this.onInput, true);
  }

  /** A short message with nothing to undo: the write did not happen. */
  notice(root: ShadowRoot, rect: DOMRect, label: string): void {
    this.dismiss();

    const node = el("div", "toast");
    // No button, and no reason to swallow a click meant for the page.
    node.style.pointerEvents = "none";
    node.append(el("span", undefined, label));

    this.place(node, root, rect);
    this.node = node;
    this.timer = window.setTimeout(() => this.dismiss(), NOTICE_MS);
  }

  private place(node: HTMLDivElement, root: ShadowRoot, rect: DOMRect): void {
    node.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 160))}px`;
    node.style.top = `${Math.min(rect.bottom + 10, window.innerHeight - 50)}px`;
    root.append(node);
  }

  dismiss(): void {
    if (this.timer !== undefined) window.clearTimeout(this.timer);
    this.timer = undefined;
    document.removeEventListener("pointerdown", this.onOutsideClick, true);
    document.removeEventListener("input", this.onInput, true);
    this.node?.remove();
    this.node = null;
  }
}
