// E2E: read-only selections get translate only; editable fields get translate
// + polish, and a rewrite can be written back and undone.
import fs from "node:fs";
import path from "node:path";
import {
  Cdp, OUT, ROOT, evaluate, json, openPage, screenshot, seedKey,
  selectInControl, selectParagraph, sleep, serve, toolbarButtons, waitFor,
} from "./e2e-lib.mjs";

const visible = (state) => state.buttons.filter((b) => b.visible).map((b) => b.label);

async function main() {
  const server = await serve();
  const key = fs.readFileSync(path.join(ROOT, "key.txt"), "utf8").trim();

  const version = await json("/json/version");
  const browser = new Cdp(version.webSocketDebuggerUrl);
  await browser.connect();
  await seedKey(browser, key);
  const tab = await openPage(browser, "http://127.0.0.1:8765/manual.html");

  // 1) read-only page text: only the translate button
  await evaluate(tab, selectParagraph(1));
  await sleep(450);
  const readonly = await evaluate(tab, toolbarButtons);
  if (JSON.stringify(visible(readonly)) !== JSON.stringify(["翻译并解释"])) {
    throw new Error(`read-only toolbar wrong: ${JSON.stringify(readonly)}`);
  }
  await screenshot(tab, "readonly-one-button.png");

  // 2) editable textarea: both buttons
  const value = () => evaluate(tab, `document.getElementById("editable-area").value`);
  const original = await value();
  const selected = await evaluate(tab, selectInControl("editable-area", 0, 26));
  await sleep(450);
  const editable = await evaluate(tab, toolbarButtons);
  if (JSON.stringify(visible(editable)) !== JSON.stringify(["翻译并解释", "润色并替换", "帮我写"])) {
    throw new Error(`editable toolbar wrong: ${JSON.stringify(editable)}`);
  }
  await screenshot(tab, "editable-three-buttons.png");

  // 3) polish card
  const clicked = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const buttons = host?.shadowRoot?.querySelectorAll(".toolbar .tbtn");
      const button = buttons && buttons[1];
      if (!button || button.hidden) return false;
      button.click();
      return true;
    })()
  `);
  if (!clicked) throw new Error("polish button not clickable");

  const rewrite = () =>
    evaluate(tab, `
      (() => {
        const host = document.getElementById("nudge-host");
        return host?.shadowRoot?.querySelector(".new")?.textContent || "";
      })()
    `);
  const first = await waitFor(async () => {
    const text = await rewrite();
    return text.length > 8 ? text : "";
  }, { timeout: 40000 });
  await waitFor(
    () =>
      evaluate(
        tab,
        `(() => {
          const b = document.getElementById("nudge-host").shadowRoot.querySelector(".card-ft .btn.primary");
          return !!b && !b.disabled;
        })()`,
      ),
    { timeout: 40000, label: "replace enabled" },
  );
  await sleep(900);
  await screenshot(tab, "polish-1-rewrite.png");

  // 4) switch tone
  const toneClicked = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const chips = Array.from(host?.shadowRoot?.querySelectorAll(".chip") || []);
      const chip = chips.find((c) => c.textContent === "更口语");
      if (!chip) return false;
      chip.click();
      return true;
    })()
  `);
  if (!toneClicked) throw new Error("tone chip not found");
  const second = await waitFor(async () => {
    const text = await rewrite();
    return text && text !== first ? text : "";
  }, { timeout: 40000, label: "tone rewrite" });
  await sleep(800);
  await screenshot(tab, "polish-2-tone.png");

  // 5) replace into the textarea
  const replaced = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const button = host?.shadowRoot?.querySelector(".card-ft .btn.primary");
      if (!button) return "no-button";
      if (button.disabled) return "disabled";
      button.click();
      return "clicked";
    })()
  `);
  await sleep(600);
  const afterReplace = await value();
  const toastVisible = await evaluate(tab, `
    !!(document.getElementById("nudge-host")?.shadowRoot?.querySelector(".toast"))
  `);
  const focusBack = await evaluate(tab, `document.activeElement?.id`);
  await screenshot(tab, "polish-3-replaced.png");

  // 6) undo
  const undoClicked = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const button = host?.shadowRoot?.querySelector(".toast button");
      if (!button) return false;
      button.click();
      return true;
    })()
  `);
  await sleep(400);
  const afterUndo = await value();

  const result = {
    selected,
    readonlyButtons: visible(readonly),
    readonlyWidth: readonly.width,
    editableButtons: visible(editable),
    editableWidth: editable.width,
    rewrite: first.slice(0, 60),
    rewriteAfterTone: second.slice(0, 60),
    toneChanged: first !== second,
    replaced,
    pageChanged: afterReplace !== original,
    focusBack,
    toastVisible,
    undoClicked,
    restored: afterUndo === original,
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "polish.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));

  if (!result.pageChanged || !result.restored || !result.toneChanged) {
    throw new Error("polish flow incomplete");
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
