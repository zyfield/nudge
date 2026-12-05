// Capture the README screenshots from the real extension.
//
// The browser has to be running with the built extension already loaded (same setup as
// docs/manual-test.md):
//
//   msedge --headless=new --remote-debugging-port=9223 --user-data-dir=.tmp/e2e-profile \
//     --disable-extensions-except=dist --load-extension=dist about:blank
//
// then:
//
//   npm run build && node tools/screenshot.mjs
//
// The DeepSeek key is read from DEEPSEEK_API_KEY, falling back to key.txt. Images land in
// docs/screenshots/, cropped to the content so they stay tight in the README.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {
  Cdp, ROOT, evaluate, json, openPage, seedKey, sleep, waitFor, waitForStableText,
} from "./e2e-lib.mjs";

const PORT = 8766;
const VIEW = { width: 1440, height: 1160 };
const OUT = path.join(ROOT, "docs", "screenshots");

/** Serve the screenshot stage, so the extension injects as it would on a real page. */
function serveDemo() {
  const file = path.join(OUT, "demo.html");
  const server = http.createServer((req, res) => {
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(data);
    });
  });
  return new Promise((resolve) =>
    server.listen(PORT, "127.0.0.1", () => {
      resolve({
        close() {
          server.closeAllConnections?.();
          server.close();
        },
      });
    }),
  );
}

/** Bottom and right edges of everything visible, so the image has no dead space. */
const contentBox = `
  (() => {
    const card = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".card");
    const nodes = [...document.querySelectorAll("header, h1, p")];
    const bottoms = nodes.map((n) => n.getBoundingClientRect().bottom);
    const rights = nodes.map((n) => n.getBoundingClientRect().right);
    if (card) {
      bottoms.push(card.getBoundingClientRect().bottom);
      rights.push(card.getBoundingClientRect().right);
    }
    return { bottom: Math.ceil(Math.max(...bottoms)), right: Math.ceil(Math.max(...rights)) };
  })()
`;

async function capture(tab, name) {
  const box = await evaluate(tab, contentBox);
  if (box.right > VIEW.width) {
    throw new Error(`card overflows the viewport: right ${box.right} > ${VIEW.width}`);
  }
  const height = Math.min(VIEW.height, box.bottom + 44);
  const shot = await tab.send("Page.captureScreenshot", {
    format: "png",
    clip: { x: 0, y: 0, width: VIEW.width, height, scale: 1 },
  });
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name);
  fs.writeFileSync(file, Buffer.from(shot.data, "base64"));
  const kb = Math.round(fs.statSync(file).size / 1024);
  console.log(`wrote docs/screenshots/${name} — ${VIEW.width}x${height}, ${kb} KB`);
}

async function main() {
  const key =
    process.env.DEEPSEEK_API_KEY ||
    fs.readFileSync(path.join(ROOT, "key.txt"), "utf8").trim();

  const server = await serveDemo();
  const version = await json("/json/version");
  const browser = new Cdp(version.webSocketDebuggerUrl);
  await browser.connect();
  await seedKey(browser, key);

  const tab = await openPage(browser, `http://127.0.0.1:${PORT}/demo.html`);
  await tab.send("Emulation.setDeviceMetricsOverride", {
    ...VIEW,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(400);

  const selected = await evaluate(
    tab,
    `(() => {
      const p = document.querySelector('[data-shot="target"]');
      const range = document.createRange();
      range.selectNodeContents(p);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
      return p.textContent.trim().slice(0, 48);
    })()`,
  );
  if (!selected) throw new Error("target paragraph not found");

  const bar = await waitFor(
    async () => {
      const state = await evaluate(
        tab,
        `(() => {
          const host = document.getElementById("nudge-host");
          const bar = host?.shadowRoot?.querySelector(".toolbar");
          if (!bar) return null;
          return {
            display: getComputedStyle(bar).display,
            labels: [...bar.querySelectorAll(".tbtn")]
              .filter((b) => !b.hidden && getComputedStyle(b).display !== "none")
              .map((b) => b.getAttribute("aria-label")),
          };
        })()`,
      );
      return state && state.display !== "none" ? state : null;
    },
    { label: "toolbar", timeout: 5000 },
  );
  // Read-only text offers translation only, which is what the screenshot should show.
  if (bar.labels.length !== 1) {
    throw new Error(`read-only toolbar wrong: ${JSON.stringify(bar)}`);
  }

  const clicked = await evaluate(
    tab,
    `(() => {
      const btn = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".toolbar .tbtn");
      if (!btn) return false;
      btn.click();
      return true;
    })()`,
  );
  if (!clicked) throw new Error("translate button not found");

  const cardText = () =>
    evaluate(
      tab,
      `(() => {
        const card = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".card");
        return card ? card.textContent || "" : "";
      })()`,
    );

  await waitFor(async () => (await cardText()).length > 40, { timeout: 30000, label: "card text" });
  const text = await waitForStableText(cardText);
  await sleep(500);
  await capture(tab, "translate.png");
  console.log(`card text: ${text.length} chars, selected: "${selected}…"`);

  tab.close();
  browser.close();
  server.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("SCREENSHOT FAILED:", err.message);
  process.exit(1);
});
