// E2E: select a paragraph, open the translate card, wait for the stream,
// and screenshot the real rendered UI.
import fs from "node:fs";
import path from "node:path";
import {
  Cdp, EXTENSION_ID, OUT, ROOT, evaluate, json, openPage, screenshot, seedKey,
  selectParagraph, sleep, serve, toolbarButtons, waitFor, waitForStableText,
} from "./e2e-lib.mjs";

async function main() {
  const server = await serve();
  const key = fs.readFileSync(path.join(ROOT, "key.txt"), "utf8").trim();

  const version = await json("/json/version");
  const browser = new Cdp(version.webSocketDebuggerUrl);
  await browser.connect();
  await seedKey(browser, key);

  const tab = await openPage(browser, `http://127.0.0.1:8765/manual.html`);

  // A freshly loaded page must not show the toolbar before any selection.
  const initialToolbar = () =>
    evaluate(tab, `
      (() => {
        const host = document.getElementById("nudge-host");
        const bar = host?.shadowRoot?.querySelector(".toolbar");
        return bar ? getComputedStyle(bar).display : "missing";
      })()
    `);
  if ((await initialToolbar()) !== "none") throw new Error("toolbar visible before selection");

  // Refresh is the exact case users hit: the overlay is recreated and must stay hidden.
  await tab.send("Page.reload");
  await waitFor(() => evaluate(tab, "document.readyState === 'complete'"), { label: "reload" });
  await sleep(500);
  if ((await initialToolbar()) !== "none") throw new Error("toolbar visible after reload");

  const selected = await evaluate(tab, selectParagraph(1));
  await sleep(400);

  // Read-only text offers translation only — no polish, no 「更多」.
  const bar = await evaluate(tab, toolbarButtons);
  const labels = bar.buttons.filter((button) => button.visible).map((button) => button.label);
  if (labels.length !== 1 || labels[0] !== "翻译并解释") {
    throw new Error(`read-only toolbar wrong: ${JSON.stringify(bar)}`);
  }
  if (await evaluate(tab, `!!document.getElementById("nudge-host")?.shadowRoot?.querySelector(".tsep")`)) {
    throw new Error("old separator is still rendered");
  }

  const cardText = () => evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const card = host?.shadowRoot?.querySelector(".card");
      return card ? card.textContent || "" : "";
    })()
  `);

  const clicked = await evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const btn = host?.shadowRoot?.querySelector(".toolbar .tbtn");
      if (!btn) return false;
      btn.click();
      return true;
    })()
  `);
  if (!clicked) throw new Error("toolbar button not found");

  await waitFor(async () => ((await cardText()).length > 30 ? true : false), {
    timeout: 30000,
    label: "card text",
  });
  const text = await waitForStableText(cardText);

  await screenshot(tab, "translate.png");
  fs.writeFileSync(
    path.join(OUT, "translate.json"),
    JSON.stringify({ extensionId: EXTENSION_ID, selected, cardText: text }, null, 2),
  );
  console.log("ok", text.length, "chars");

  tab.close();
  browser.close();
  server.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("E2E FAILED:", err.message);
  process.exit(1);
});
