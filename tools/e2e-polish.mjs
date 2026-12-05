// E2E: polish → switch tone → replace → undo, all through the real UI.
import fs from "node:fs";
import path from "node:path";
import {
  Cdp, OUT, ROOT, evaluate, json, openPage, screenshot, seedKey,
  selectParagraph, sleep, serve, waitFor,
} from "./e2e-lib.mjs";

async function main() {
  const server = await serve();
  const key = fs.readFileSync(path.join(ROOT, "key.txt"), "utf8").trim();

  const version = await json("/json/version");
  const browser = new Cdp(version.webSocketDebuggerUrl);
  await browser.connect();
  await seedKey(browser, key);
  const tab = await openPage(browser, "http://127.0.0.1:8765/manual.html");

  const pageText = (n) => evaluate(tab, `document.querySelectorAll("p")[${n}].textContent`);

  // 1) select the nested-tag paragraph and open the polish card
  const original = await pageText(3);
  await evaluate(tab, selectParagraph(3));
  await sleep(350);
  const opened = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const buttons = host?.shadowRoot?.querySelectorAll(".toolbar .tbtn");
      if (!buttons || !buttons[1]) return false;
      buttons[1].click();
      return true;
    })()
  `);
  if (!opened) throw new Error("polish button not found");

  const rewrite = await waitFor(async () => {
    const text = await evaluate(tab, `
      (() => {
        const host = document.getElementById("nudge-host");
        return host?.shadowRoot?.querySelector(".new")?.textContent || "";
      })()
    `);
    return text.length > 30 && !text.includes("原文") ? text : "";
  }, { timeout: 40000 });
  await sleep(1200);
  await screenshot(tab, "polish-1-rewrite.png");

  // 2) switch the tone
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
  await sleep(2500);
  const rewrite2 = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      return host?.shadowRoot?.querySelector(".new")?.textContent || "";
    })()
  `);
  await screenshot(tab, "polish-2-tone.png");

  // 3) replace
  const replaced = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const btn = host?.shadowRoot?.querySelector(".btns .btn.primary") ||
                  host?.shadowRoot?.querySelector(".card-ft .btn.primary");
      if (!btn) return "no-button";
      if (btn.disabled) return "disabled";
      btn.click();
      return "clicked";
    })()
  `);
  await sleep(600);
  const afterReplace = await pageText(3);
  const toastVisible = await evaluate(tab, `
    !!(document.getElementById("nudge-host")?.shadowRoot?.querySelector(".toast"))
  `);
  await screenshot(tab, "polish-3-replaced.png");

  // 4) undo
  const undoClicked = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const btn = host?.shadowRoot?.querySelector(".toast button");
      if (!btn) return false;
      btn.click();
      return true;
    })()
  `);
  await sleep(400);
  const afterUndo = await pageText(3);

  const result = {
    original: original.slice(0, 60),
    rewrite: rewrite.slice(0, 60),
    rewriteAfterTone: rewrite2.slice(0, 60),
    toneChanged: rewrite !== rewrite2,
    replaced,
    afterReplace: afterReplace.slice(0, 60),
    pageChanged: afterReplace !== original,
    toastVisible,
    undoClicked,
    restored: afterUndo === original,
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "polish.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));

  tab.close();
  browser.close();
  server.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("E2E FAILED:", err.message);
  process.exit(1);
});
