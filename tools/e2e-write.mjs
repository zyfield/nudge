// E2E: a bare caret in an editable field shows only 「帮我写」; the dialog
// generates a draft, inserts it at the caret, and the toast can undo it.
import fs from "node:fs";
import path from "node:path";
import {
  Cdp, OUT, PORT, ROOT, evaluate, json, openPage, screenshot, seedKey, serve, sleep,
  toolbarButtons, waitFor,
} from "./e2e-lib.mjs";

const visible = (state) => state.buttons.filter((b) => b.visible).map((b) => b.label);

const caretIn = (id) => `
  (() => {
    const el = document.getElementById(${JSON.stringify(id)});
    if (!el) return null;
    el.focus();
    if ("setSelectionRange" in el) el.setSelectionRange(0, 0);
    else {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(true);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
    return true;
  })()
`;

const clickWrite = `
  (() => {
    const host = document.getElementById("nudge-host");
    const buttons = host?.shadowRoot?.querySelectorAll(".toolbar .tbtn");
    const button = buttons && buttons[2];
    if (!button || button.hidden) return false;
    button.click();
    return true;
  })()
`;

const fillGist = (gist) => `
  (() => {
    const host = document.getElementById("nudge-host");
    const area = host?.shadowRoot?.querySelector(".write-input");
    if (!area) return false;
    area.value = ${JSON.stringify(gist)};
    area.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    return true;
  })()
`;

const clickPrimary = `
  (() => {
    const host = document.getElementById("nudge-host");
    const button = host?.shadowRoot?.querySelector(".card-ft .btn.primary");
    if (!button) return "missing";
    if (button.disabled) return "disabled";
    button.click();
    return "clicked";
  })()
`;

const readDraft = `
  (() => {
    const host = document.getElementById("nudge-host");
    return host?.shadowRoot?.querySelector(".card-bd .trans")?.textContent || "";
  })()
`;

const toastVisible = `
  !!(document.getElementById("nudge-host")?.shadowRoot?.querySelector(".toast"))
`;

const clickUndo = `
  (() => {
    const button = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".toast button");
    if (!button) return false;
    button.click();
    return true;
  })()
`;

async function waitForDraft(tab) {
  const draft = await waitFor(async () => {
    const text = await evaluate(tab, readDraft);
    return text && text.trim().length > 5 ? text : "";
  }, { timeout: 60000, label: "write draft" });
  await waitFor(
    () =>
      evaluate(
        tab,
        `(() => {
          const host = document.getElementById("nudge-host");
          const button = host?.shadowRoot?.querySelector(".card-ft .btn.primary");
          return !!button && !button.disabled;
        })()`,
      ),
    { timeout: 60000, label: "insert enabled" },
  );
  return draft;
}

async function main() {
  const server = await serve();
  const key = fs.readFileSync(path.join(ROOT, "key.txt"), "utf8").trim();

  const version = await json("/json/version");
  const browser = new Cdp(version.webSocketDebuggerUrl);
  await browser.connect();
  await seedKey(browser, key);
  const tab = await openPage(browser, `http://127.0.0.1:${PORT}/manual.html`);
  await waitFor(
    () => evaluate(tab, `document.getElementById("nudge-host")?.dataset.nudgeReady === "1"`),
    { label: "content script ready" },
  );

  // 1) caret in a textarea: only the write button
  await evaluate(tab, caretIn("write-area"));
  await sleep(500);
  const caretToolbar = await evaluate(tab, toolbarButtons);
  if (JSON.stringify(visible(caretToolbar)) !== JSON.stringify(["帮我写"])) {
    throw new Error(`caret toolbar wrong: ${JSON.stringify(caretToolbar)}`);
  }
  await screenshot(tab, "write-1-caret-toolbar.png");

  // 2) open the dialog and fill the gist
  if (!(await evaluate(tab, clickWrite))) throw new Error("write button not clickable");
  await sleep(400);
  if (!(await evaluate(tab, fillGist("谢谢对方的解释，说明我们下周三才能上线。")))) {
    throw new Error("write form missing");
  }
  await screenshot(tab, "write-2-dialog.png");

  // 3) generate and wait for the draft
  const generated = await evaluate(tab, clickPrimary);
  if (generated !== "clicked") throw new Error(`generate failed: ${generated}`);
  const draft = await waitForDraft(tab);
  await screenshot(tab, "write-3-draft.png");

  // 4) insert at the caret and undo
  const inserted = await evaluate(tab, clickPrimary);
  if (inserted !== "clicked") throw new Error(`insert failed: ${inserted}`);
  await sleep(500);
  const value = await evaluate(tab, `document.getElementById("write-area").value`);
  const focused = await evaluate(tab, "document.activeElement?.id");
  const toast = await evaluate(tab, toastVisible);
  await screenshot(tab, "write-4-inserted.png");

  const undone = await evaluate(tab, clickUndo);
  await sleep(400);
  const restored = await evaluate(tab, `document.getElementById("write-area").value`);

  // 5) the same flow in a contenteditable host (Gmail / Jira path)
  await evaluate(tab, caretIn("write-box"));
  await sleep(500);
  const boxToolbar = await evaluate(tab, toolbarButtons);
  if (JSON.stringify(visible(boxToolbar)) !== JSON.stringify(["帮我写"])) {
    throw new Error(`contenteditable caret toolbar wrong: ${JSON.stringify(boxToolbar)}`);
  }
  if (!(await evaluate(tab, clickWrite))) throw new Error("contenteditable write button missing");
  await sleep(400);
  await evaluate(tab, fillGist("用一句话确认我明天会把修复发过去。"));
  const boxGenerate = await evaluate(tab, clickPrimary);
  if (boxGenerate !== "clicked") throw new Error(`contenteditable generate failed: ${boxGenerate}`);
  const boxDraft = await waitForDraft(tab);
  const boxInsert = await evaluate(tab, clickPrimary);
  if (boxInsert !== "clicked") throw new Error(`contenteditable insert failed: ${boxInsert}`);
  await sleep(500);
  const boxText = await evaluate(tab, `document.getElementById("write-box").textContent`);
  const boxToast = await evaluate(tab, toastVisible);
  const boxUndone = await evaluate(tab, clickUndo);
  await sleep(400);
  const boxRestored = await evaluate(tab, `document.getElementById("write-box").textContent`);
  await screenshot(tab, "write-5-contenteditable.png");

  const result = {
    caretButtons: visible(caretToolbar),
    generated: draft.slice(0, 80),
    insertedValue: value.slice(0, 80),
    inserted: value.length > 0,
    focusBack: focused,
    toastVisible: toast,
    undone,
    restored: restored === "",
    boxButtons: visible(boxToolbar),
    boxGenerated: boxDraft.slice(0, 80),
    boxInserted: (boxText ?? "").length > 0,
    boxToastVisible: boxToast,
    boxUndone,
    boxRestored: (boxRestored ?? "") === "",
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "write.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));

  if (
    !result.inserted ||
    !result.focusBack ||
    !result.toastVisible ||
    !result.undone ||
    !result.restored ||
    !result.boxInserted ||
    !result.boxToastVisible ||
    !result.boxUndone ||
    !result.boxRestored
  ) {
    throw new Error("write flow incomplete");
  }

  tab.close();
  browser.close();
  server.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("E2E FAILED:", err.message);
  process.exit(1);
});
