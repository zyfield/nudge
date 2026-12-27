// Shared helpers for the CDP end-to-end checks.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

export const ROOT = process.cwd();
export const OUT = path.join(ROOT, ".tmp", "e2e");
export const CDP_PORT = process.env.NUDGE_CDP_PORT || "9223";
export const CDP = `http://127.0.0.1:${CDP_PORT}`;
export const PORT = Number(process.env.NUDGE_FIXTURE_PORT || 8765);
// Unpacked extensions get an id derived from their absolute path, so this is
// stable for E:\Dev\nudge\dist. Override with NUDGE_EXT_ID if the path moves.
export const EXTENSION_ID =
  process.env.NUDGE_EXT_ID || "mndgmnnfbcpdokmldlblfojcibogjchp";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Cdp {
  constructor(url) {
    this.url = url;
    this.id = 0;
    this.pending = new Map();
    this.ws = null;
  }
  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  close() {
    this.ws?.close();
  }
}

export async function json(pathname) {
  const res = await fetch(CDP + pathname);
  return res.json();
}

export async function findNudgeWorker() {
  const targets = await json("/json/list");
  for (const target of targets) {
    if (target.type !== "service_worker" || !target.url.endsWith("/background.js")) continue;
    const cdp = new Cdp(target.webSocketDebuggerUrl);
    await cdp.connect();
    try {
      const out = await cdp.send("Runtime.evaluate", {
        expression: "chrome.runtime.getManifest().name",
        returnByValue: true,
      });
      const name = out?.result?.value;
      if (name === "Nudge" || name === "__MSG_extensionName__") return { target, cdp };
    } catch {
      /* not ours */
    }
    cdp.close();
  }
  return null;
}

/** Write the API key through the options page (extension context, no SW needed). */
export async function seedKey(browser, key) {
  const tab = await openPage(browser, `chrome-extension://${EXTENSION_ID}/options.html`);
  // On a fresh profile the extension APIs can be a beat behind the document.
  await waitFor(
    () => evaluate(tab, "typeof chrome !== 'undefined' && !!chrome.storage?.local"),
    { label: "extension storage" },
  );
  const stored = await evaluate(
    tab,
    `chrome.storage.local
      .set({ apiKey: ${JSON.stringify(key)}, model: "deepseek-flash", privacyConsentVersion: 1 })
      .then(() => chrome.storage.local.get("apiKey"))
      .then((v) => (v.apiKey || "").length)`,
  );
  await tab.send("Page.close").catch(() => {});
  tab.close();
  if (!stored) throw new Error("api key was not stored");
}

export function serve() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const file = path.join(ROOT, "test", path.basename(url.pathname));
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

export async function waitFor(fn, { timeout = 20000, every = 200, label = "condition" } = {}) {
  const started = Date.now();
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() - started > timeout) throw new Error(`timeout: ${label}`);
    await sleep(every);
  }
}

export async function evaluate(cdp, expression) {
  const out = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (out?.exceptionDetails) throw new Error(JSON.stringify(out.exceptionDetails));
  return out?.result?.value;
}

export async function openPage(browser, url) {
  const created = await browser.send("Target.createTarget", { url });
  const target = await waitFor(
    async () => {
      const list = await json("/json/list");
      return list.find((t) => t.id === created.targetId && t.webSocketDebuggerUrl);
    },
    { label: "page target" },
  );
  const tab = new Cdp(target.webSocketDebuggerUrl);
  await tab.connect();
  await tab.send("Page.enable");
  await tab.send("Runtime.enable");
  // Headless tabs are not focused, and an unfocused document ignores
  // programmatic selections — force focus so selection behaves like a user's.
  await tab.send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
  await tab.send("Page.bringToFront").catch(() => {});
  await tab.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await waitFor(() => evaluate(tab, "document.readyState === 'complete'"), {
    label: "page load",
  });
  return tab;
}

export async function screenshot(tab, name) {
  fs.mkdirSync(OUT, { recursive: true });
  const shot = await tab.send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(shot.data, "base64"));
}

export const selectParagraph = (index) => `
  (() => {
    const p = document.querySelectorAll("p")[${index}];
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
    return p.textContent.slice(0, 40);
  })()
`;

/** Select characters [start, end) inside an input or textarea. */
export const selectInControl = (id, start, end) => `
  (() => {
    const el = document.getElementById(${JSON.stringify(id)});
    if (!el) return null;
    el.focus();
    el.setSelectionRange(${start}, ${end});
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
    return el.value.slice(${start}, ${end});
  })()
`;

/** Buttons of the floating toolbar with their real visibility. */
export const toolbarButtons = `
  (() => {
    const host = document.getElementById("nudge-host");
    const bar = host?.shadowRoot?.querySelector(".toolbar");
    if (!bar) return { display: "missing", buttons: [] };
    return {
      display: getComputedStyle(bar).display,
      width: Math.round(bar.getBoundingClientRect().width),
      buttons: [...bar.querySelectorAll(".tbtn")].map((b) => ({
        label: b.getAttribute("aria-label"),
        visible: !b.hidden && getComputedStyle(b).display !== "none",
        disabled: b.disabled,
      })),
    };
  })()
`;


export const clickToolbar = (index) => `
  (() => {
    const host = document.getElementById("nudge-host");
    const buttons = host?.shadowRoot?.querySelectorAll(".toolbar .tbtn");
    const btn = buttons && buttons[${index}];
    if (!btn) return false;
    btn.click();
    return true;
  })()
`;

export const cardQuery = (selector) => `
  (() => {
    const host = document.getElementById("nudge-host");
    const node = host?.shadowRoot?.querySelector(${JSON.stringify(selector)});
    return node ? node.textContent || "" : null;
  })()
`;

export async function waitForStableText(read, { settle = 3, every = 350, timeout = 40000 } = {}) {
  let last = "";
  let stable = 0;
  const started = Date.now();
  while (stable < settle) {
    if (Date.now() - started > timeout) throw new Error("stream did not settle");
    const text = (await read()) ?? "";
    if (text && text === last) stable += 1;
    else {
      stable = 0;
      last = text;
    }
    await sleep(every);
  }
  return last;
}
