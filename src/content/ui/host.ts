const CSS = `
:host { all: initial; }
:host([data-theme="light"]) {
  --ink: #1f1f1f; --muted: #5f6368; --faint: #9aa0a6;
  --line: #e6e8eb; --hair: #f0f1f3; --surface: #ffffff;
  --hover: #f1f3f4; --press: #e8eaed;
  --shadow: 0 6px 20px rgba(0,0,0,.10), 0 1px 3px rgba(0,0,0,.08);
  --shadow-sm: 0 2px 8px rgba(0,0,0,.12), 0 1px 2px rgba(0,0,0,.06);
  --green: #34a853; --green-bg: #f0f9f1;
  --on-ink: #ffffff;
}
:host([data-theme="dark"]) {
  --ink: #e8eaed; --muted: #9aa0a6; --faint: #80868b;
  --line: #3a3d41; --hair: #2b2d30; --surface: #26282b;
  --hover: #33363a; --press: #3a3d41;
  --shadow: 0 8px 24px rgba(0,0,0,.5), 0 1px 3px rgba(0,0,0,.4);
  --shadow-sm: 0 2px 10px rgba(0,0,0,.5);
  --green: #81c995; --green-bg: #1f2b22;
  --on-ink: #17181a;
}
* { box-sizing: border-box; font-family: "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, sans-serif; }

.toolbar {
  position: fixed; display: inline-flex; align-items: center; gap: 2px; padding: 3px;
  background: var(--surface); border: 1px solid var(--line); border-radius: 10px;
  box-shadow: var(--shadow-sm); pointer-events: auto;
}
.tbtn {
  width: 30px; height: 30px; border: 0; background: transparent; border-radius: 7px;
  display: grid; place-items: center; color: var(--muted); cursor: pointer; padding: 0;
}
.tbtn svg { width: 18px; height: 18px; stroke-width: 1.8; }
.tbtn:hover { background: var(--hover); color: var(--ink); }
.tbtn.active { background: var(--press); color: var(--ink); }
.tbtn:disabled { opacity: .38; cursor: default; }
.tbtn:disabled:hover { background: transparent; color: var(--muted); }
.tsep { width: 1px; height: 16px; background: var(--line); margin: 0 3px; }

.tip {
  position: fixed; transform: translate(-50%, -100%);
  background: #202124; color: #fff; font-size: 11.5px; line-height: 1;
  padding: 6px 8px; border-radius: 6px; white-space: nowrap;
  box-shadow: 0 2px 8px rgba(0,0,0,.25); pointer-events: none;
}
.tip::after {
  content: ""; position: absolute; left: 50%; top: 100%; transform: translateX(-50%);
  border: 4px solid transparent; border-top-color: #202124;
}

.card {
  position: fixed; width: 404px; background: var(--surface); border: 1px solid var(--line);
  border-radius: 14px; box-shadow: var(--shadow); overflow: hidden; pointer-events: auto;
  display: flex; flex-direction: column; max-height: min(70vh, 560px); color: var(--ink);
}
.card-hd { display: flex; gap: 10px; align-items: flex-start; padding: 13px 14px 11px; border-bottom: 1px solid var(--hair); flex: 0 0 auto; }
.mark { flex: 0 0 auto; width: 20px; height: 20px; color: var(--muted); margin-top: 2px; }
.quote {
  font-size: 12.5px; line-height: 1.5; color: var(--muted);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.card-bd { padding: 14px 16px 6px; overflow-y: auto; flex: 1 1 auto; min-height: 0; }
.block + .block { margin-top: 14px; }
.label { font-size: 10.5px; letter-spacing: 1.1px; color: var(--faint); margin-bottom: 5px; }
.trans { font-size: 15px; line-height: 1.72; white-space: pre-wrap; }
.expl { font-size: 13.5px; line-height: 1.72; color: var(--muted); white-space: pre-wrap; }
.hint { font-size: 10.5px; color: var(--faint); padding: 0 16px 10px; flex: 0 0 auto; }
.card-ft { display: flex; align-items: center; gap: 8px; padding: 10px 12px 12px; border-top: 1px solid var(--hair); flex: 0 0 auto; }
.input {
  flex: 1; height: 34px; background: var(--hover); border: 1px solid transparent; border-radius: 8px;
  padding: 0 11px; font-size: 12.5px; color: var(--ink); outline: none;
}
.input::placeholder { color: var(--faint); }
.input:focus { border-color: var(--line); background: var(--surface); }
.send {
  width: 28px; height: 28px; border-radius: 50%; border: 0; background: var(--ink); color: var(--on-ink);
  display: grid; place-items: center; cursor: pointer; flex: 0 0 auto;
}
.send svg { width: 15px; height: 15px; stroke-width: 2.2; }
.send:disabled { opacity: .35; cursor: default; }

.panel { border-left: 2.5px solid var(--green); background: var(--green-bg); border-radius: 8px; padding: 10px 12px; }
.orig { font-size: 12.5px; line-height: 1.6; color: var(--faint); }
.chips { display: flex; align-items: center; gap: 6px; margin-top: 14px; flex-wrap: wrap; }
.chips .label { margin: 0 2px 0 0; }
.chip {
  height: 26px; padding: 0 12px; border-radius: 13px; border: 1px solid var(--line);
  background: var(--surface); color: var(--muted); font-size: 12px; cursor: pointer;
}
.chip:hover { background: var(--hover); }
.chip[aria-pressed="true"] { background: var(--press); border-color: var(--faint); color: var(--ink); font-weight: 600; }
.btns { display: flex; align-items: center; gap: 8px; padding: 12px 14px 14px; flex: 0 0 auto; }
.btn {
  height: 34px; padding: 0 14px; border-radius: 8px; border: 1px solid var(--line);
  background: var(--surface); color: var(--ink); font-size: 12.5px; font-weight: 550; cursor: pointer;
}
.btn:hover { background: var(--hover); }
.btn.primary { background: var(--ink); color: var(--on-ink); border-color: var(--ink); }
.btn.primary:disabled { opacity: .4; cursor: default; }
.btn.text { border-color: transparent; background: transparent; color: var(--faint); margin-left: auto; }

.skeleton { display: grid; gap: 9px; padding: 4px 0; }
.skeleton i { display: block; height: 12px; border-radius: 6px; background: var(--hair); animation: pulse 1.2s ease-in-out infinite; }
.skeleton i:nth-child(2) { width: 88%; }
.skeleton i:nth-child(3) { width: 64%; }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }

.err { padding: 18px 0 8px; font-size: 13px; color: var(--muted); }
.err b { display: block; color: var(--ink); font-size: 13.5px; margin-bottom: 4px; }

.toast {
  position: fixed; display: inline-flex; align-items: center; gap: 10px; padding: 8px 12px;
  background: #202124; color: #f1f3f4; font-size: 12px; border-radius: 9px;
  box-shadow: 0 6px 18px rgba(0,0,0,.25); pointer-events: auto;
}
.toast button { border: 0; background: transparent; color: #8ab4f8; font-size: 12px; font-weight: 600; cursor: pointer; padding: 0; }

.menu {
  position: fixed; min-width: 128px; padding: 4px; background: var(--surface);
  border: 1px solid var(--line); border-radius: 9px; box-shadow: var(--shadow-sm);
  pointer-events: auto;
}
.menu button {
  display: block; width: 100%; text-align: left; border: 0; background: transparent;
  color: var(--ink); font-size: 12.5px; padding: 7px 12px; border-radius: 6px; cursor: pointer;
}
.menu button:hover { background: var(--hover); }
`;

export type Overlay = { host: HTMLElement; root: ShadowRoot };

let cached: Overlay | null = null;

export function ensureHost(): Overlay {
  if (cached && cached.host.isConnected) return cached;

  const host = document.createElement("div");
  host.id = "nudge-host";
  host.setAttribute("data-theme", "light");
  host.style.cssText =
    "all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;";

  const root = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = CSS;
  root.append(style);
  document.documentElement.append(host);

  cached = { host, root };
  return cached;
}

export function setTheme(theme: "light" | "dark"): void {
  ensureHost().host.setAttribute("data-theme", theme);
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function icon(paths: string, viewBox = "0 0 24 24"): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.innerHTML = paths;
  svg.append(group);
  return svg;
}

export const PATHS = {
  languages:
    '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  wand:
    '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/>',
  ellipsis:
    '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  arrowUp: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  brand: '<rect x="2" y="14" width="20" height="6" rx="3" fill="currentColor"/><circle cx="26" cy="8" r="4" fill="currentColor"/>',
} as const;
