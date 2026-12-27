// Capture the three 1280x800 Microsoft Edge Add-ons listing screenshots from
// the real extension. Start a browser with dist/ loaded and CDP on 9223 first:
//
//   msedge --headless=new --remote-debugging-port=9223 \
//     --user-data-dir=.tmp/store-profile \
//     --disable-extensions-except=dist --load-extension=dist about:blank
//
// then:
//
//   npm run build && npm run store:screenshots
//
// The DeepSeek key is read from DEEPSEEK_API_KEY, falling back to key.txt.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {
  Cdp, ROOT, evaluate, json, openPage, seedKey, sleep, toolbarButtons, waitFor,
  waitForStableText,
} from "./e2e-lib.mjs";

const PORT = Number(process.env.NUDGE_STORE_PORT || 8767);
const OUT = path.join(ROOT, "docs", "store", "edge");
const DEMO = path.join(OUT, "demo.html");
const VIEW = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };
const GIST = "谢谢对方的解释，说明我们下周三才能上线。";

function serveDemo() {
  const server = http.createServer((req, res) => {
    fs.readFile(DEMO, (err, data) => {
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

async function setViewport(tab) {
  await tab.send("Emulation.setDeviceMetricsOverride", VIEW);
  await waitFor(
    () => evaluate(tab, `document.getElementById("nudge-host")?.dataset.nudgeReady === "1"`),
    { label: "content script ready" },
  );
  await sleep(300);
}

async function cardText(tab) {
  return await evaluate(
    tab,
    `(() => {
      const card = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".card");
      return card ? card.textContent || "" : "";
    })()`,
  );
}

async function cardRect(tab) {
  return await evaluate(
    tab,
    `(() => {
      const card = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".card");
      if (!card) return null;
      const r = card.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    })()`,
  );
}

async function fitCard(tab) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const rect = await cardRect(tab);
    if (!rect) throw new Error("card is missing before capture");
    if (rect.left < 4 || rect.right > VIEW.width - 4) {
      throw new Error(`card does not fit horizontally: ${JSON.stringify(rect)}`);
    }
    if (rect.top >= 4 && rect.bottom <= VIEW.height - 8) return rect;
    const delta = rect.bottom > VIEW.height - 8 ? rect.bottom - (VIEW.height - 24) : rect.top - 16;
    await evaluate(tab, `window.scrollBy(0, ${Math.ceil(delta)})`);
    await sleep(450);
  }
  const rect = await cardRect(tab);
  throw new Error(`card does not fit 1280x800: ${JSON.stringify(rect)}`);
}

async function capture(tab, name) {
  const shot = await tab.send("Page.captureScreenshot", { format: "png" });
  const buf = Buffer.from(shot.data, "base64");
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width !== VIEW.width || height !== VIEW.height) {
    throw new Error(`${name}: expected ${VIEW.width}x${VIEW.height}, got ${width}x${height}`);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name);
  fs.writeFileSync(file, buf);
  console.log(`wrote docs/store/edge/${name} — ${width}x${height}`);
}

const selectTranslateTarget = `
  (() => {
    const p = document.getElementById("translate-target");
    if (!p) return null;
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
    return p.textContent.trim().slice(0, 60);
  })()
`;

const clickButton = (index) => `
  (() => {
    const host = document.getElementById("nudge-host");
    const button = host?.shadowRoot?.querySelectorAll(".toolbar .tbtn")[${index}];
    if (!button || button.hidden) return false;
    button.click();
    return true;
  })()
`;

const clickPrimary = `
  (() => {
    const button = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".card-ft .btn.primary");
    if (!button) return "missing";
    if (button.disabled) return "disabled";
    button.click();
    return "clicked";
  })()
`;

const readRewrite = `
  (() => {
    const host = document.getElementById("nudge-host");
    return host?.shadowRoot?.querySelector(".new")?.textContent || "";
  })()
`;

const readDraft = `
  (() => {
    const host = document.getElementById("nudge-host");
    return host?.shadowRoot?.querySelector(".card-bd .trans")?.textContent || "";
  })()`;

const visibleLabels = (state) => state.buttons.filter((b) => b.visible).map((b) => b.label);

async function screenshotTranslate(browser, url) {
  const tab = await openPage(browser, url);
  await setViewport(tab);
  if (!(await evaluate(tab, selectTranslateTarget))) throw new Error("translate target missing");
  await waitFor(
    async () => {
      const state = await evaluate(tab, toolbarButtons);
      return state.display !== "none" && visibleLabels(state).includes("翻译并解释");
    },
    { timeout: 5000, label: "translate toolbar" },
  );
  if (!(await evaluate(tab, clickButton(0)))) throw new Error("translate button missing");
  await waitFor(async () => (await cardText(tab)).length > 40, {
    timeout: 60000,
    label: "translation card",
  });
  await waitForStableText(() => cardText(tab), { timeout: 60000 });
  await sleep(600);
  await fitCard(tab);
  await capture(tab, "screenshot-translate.png");
  tab.close();
}

async function scrollToReply(tab) {
  await evaluate(
    tab,
    `(() => {
      const reply = document.getElementById("reply");
      if (!reply) return false;
      reply.scrollIntoView({ block: "start" });
      window.scrollBy(0, -24);
      return true;
    })()`,
  );
  await sleep(400);
}

async function screenshotPolish(browser, url) {
  const tab = await openPage(browser, url);
  await setViewport(tab);
  await scrollToReply(tab);
  const selected = await evaluate(
    tab,
    `(() => {
      const el = document.getElementById("reply-box");
      if (!el) return "";
      el.focus();
      const dot = el.value.indexOf(". ");
      const end = dot >= 0 ? dot + 1 : Math.min(el.value.length, 68);
      el.setSelectionRange(0, end);
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
      return el.value.slice(0, end);
    })()`,
  );
  if (!selected) throw new Error("polish source text missing");
  await waitFor(
    async () => {
      const state = await evaluate(tab, toolbarButtons);
      return state.display !== "none" && visibleLabels(state).includes("润色并替换");
    },
    { timeout: 5000, label: "polish toolbar" },
  );
  if (!(await evaluate(tab, clickButton(1)))) throw new Error("polish button missing");
  await waitFor(
    async () => {
      const text = await evaluate(tab, readRewrite);
      return text && text.trim().length > 8;
    },
    { timeout: 60000, label: "polish rewrite" },
  );
  await waitFor(
    () =>
      evaluate(
        tab,
        `(() => {
          const button = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".card-ft .btn.primary");
          return !!button && !button.disabled;
        })()`,
      ),
    { timeout: 60000, label: "replace enabled" },
  );
  await sleep(800);
  await fitCard(tab);
  await capture(tab, "screenshot-polish.png");
  tab.close();
}

async function screenshotWrite(browser, url) {
  const tab = await openPage(browser, url);
  await setViewport(tab);
  await scrollToReply(tab);
  await evaluate(
    tab,
    `(() => {
      const el = document.getElementById("reply-box");
      if (!el) return false;
      el.focus();
      el.value = "";
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.setSelectionRange(0, 0);
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
      return true;
    })()`,
  );
  await waitFor(
    async () => {
      const state = await evaluate(tab, toolbarButtons);
      const labels = visibleLabels(state);
      return state.display !== "none" && labels.length === 1 && labels[0] === "帮我写";
    },
    { timeout: 5000, label: "write toolbar" },
  );
  if (!(await evaluate(tab, clickButton(2)))) throw new Error("write button missing");
  await waitFor(
    () => evaluate(tab, `!!document.getElementById("nudge-host")?.shadowRoot?.querySelector(".write-input")`),
    { timeout: 5000, label: "write form" },
  );
  const filled = await evaluate(
    tab,
    `(() => {
      const area = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".write-input");
      if (!area) return false;
      area.value = ${JSON.stringify(GIST)};
      area.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      return true;
    })()`,
  );
  if (!filled) throw new Error("write gist field missing");
  await waitFor(
    () =>
      evaluate(
        tab,
        `(() => {
          const button = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".card-ft .btn.primary");
          return !!button && !button.disabled;
        })()`,
      ),
    { timeout: 5000, label: "generate enabled" },
  );
  const generated = await evaluate(tab, clickPrimary);
  if (generated !== "clicked") throw new Error(`generate failed: ${generated}`);
  await waitFor(
    async () => {
      const text = await evaluate(tab, readDraft);
      return text && text.trim().length > 20;
    },
    { timeout: 60000, label: "write draft" },
  );
  await waitFor(
    () =>
      evaluate(
        tab,
        `(() => {
          const button = document.getElementById("nudge-host")?.shadowRoot?.querySelector(".card-ft .btn.primary");
          return !!button && !button.disabled;
        })()`,
      ),
    { timeout: 60000, label: "insert enabled" },
  );
  await waitForStableText(
    () => evaluate(tab, readDraft),
    { timeout: 60000 },
  );
  await sleep(600);
  await fitCard(tab);
  await capture(tab, "screenshot-write.png");
  tab.close();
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

  const url = `http://127.0.0.1:${PORT}/demo.html`;
  await screenshotTranslate(browser, url);
  await screenshotPolish(browser, url);
  await screenshotWrite(browser, url);

  browser.close();
  server.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("STORE SCREENSHOT FAILED:", err.message);
  process.exit(1);
});
