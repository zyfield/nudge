// E2E: select a paragraph, open the translate card, wait for the stream,
// and screenshot the real rendered UI.
import fs from "node:fs";
import path from "node:path";
import {
  Cdp, EXTENSION_ID, OUT, ROOT, evaluate, json, openPage, screenshot, seedKey,
  selectParagraph, sleep, serve, waitFor, waitForStableText,
} from "./e2e-lib.mjs";

async function main() {
  const server = await serve();
  const key = fs.readFileSync(path.join(ROOT, "key.txt"), "utf8").trim();

  const version = await json("/json/version");
  const browser = new Cdp(version.webSocketDebuggerUrl);
  await browser.connect();
  await seedKey(browser, key);

  const tab = await openPage(browser, `http://127.0.0.1:8765/manual.html`);
  const selected = await evaluate(tab, selectParagraph(1));
  await sleep(400);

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

  const cardText = () => evaluate(tab, `
    (() => {
      const host = document.getElementById("nudge-host");
      const card = host?.shadowRoot?.querySelector(".card");
      return card ? card.textContent || "" : "";
    })()
  `);

  await waitFor(async () => ((await cardText()).length > 30 ? true : false), { timeout: 30000 });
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
}

main().catch((err) => {
  console.error("E2E FAILED:", err.message);
  process.exit(1);
});
