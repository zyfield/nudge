import { afterEach, describe, expect, it, vi } from "vitest";
import { Toast } from "../src/content/ui/toast";

const rect = {
  x: 10,
  y: 20,
  left: 10,
  top: 20,
  right: 110,
  bottom: 40,
  width: 100,
  height: 20,
  toJSON: () => ({}),
} as DOMRect;

function makeRoot(): ShadowRoot {
  const host = document.createElement("div");
  document.body.append(host);
  return host.attachShadow({ mode: "open" });
}

describe("Toast", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows the default replace copy", () => {
    const root = makeRoot();
    const toast = new Toast();
    toast.show(root, rect, vi.fn());
    expect(root.querySelector(".toast")?.textContent).toContain("已替换");
    toast.dismiss();
  });

  it("shows a custom label after writing", () => {
    const root = makeRoot();
    const toast = new Toast();
    toast.show(root, rect, vi.fn(), "已插入");
    expect(root.querySelector(".toast")?.textContent).toContain("已插入");
    toast.dismiss();
  });

  it("runs the undo callback and disappears", () => {
    const root = makeRoot();
    const toast = new Toast();
    const undo = vi.fn();
    toast.show(root, rect, undo);
    (root.querySelector(".toast button") as HTMLButtonElement).click();
    expect(undo).toHaveBeenCalledOnce();
    expect(root.querySelector(".toast")).toBeNull();
  });

  it("dismisses when the user types, so undo cannot eat later edits", () => {
    const root = makeRoot();
    const toast = new Toast();
    toast.show(root, rect, vi.fn());
    document.body.dispatchEvent(new Event("input", { bubbles: true }));
    expect(root.querySelector(".toast")).toBeNull();
  });

  it("shows a failed write as a plain message, with nothing to undo", () => {
    const root = makeRoot();
    const toast = new Toast();
    toast.notice(root, rect, "没能插入，页面没接受这段文字");
    const node = root.querySelector(".toast");
    expect(node?.textContent).toBe("没能插入，页面没接受这段文字");
    expect(node?.querySelector("button")).toBeNull();
    toast.dismiss();
  });
});
