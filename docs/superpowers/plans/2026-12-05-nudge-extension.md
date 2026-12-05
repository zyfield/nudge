# Nudge 扩展 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 一个 Chromium MV3 扩展：网页上划词出现浮动工具栏，能把选中的文字翻译并解释、或润色后替换回页面。

**Architecture:** 内容脚本只碰 DOM 与 UI（Shadow DOM 隔离），所有网络请求经 service worker（内容脚本的跨域请求受页面同源策略约束）；SW 解析 SSE，通过长连接端口把 delta 推回内容脚本。

**Tech Stack:** TypeScript 5、esbuild、vitest + jsdom、@types/chrome；无运行时依赖。

**Spec:** `docs/design.md`（本计划的依据；执行者先读它）

## Global Constraints

- Chromium ≥ 120；只处理 `http/https` 页面；`all_frames: false`；内容脚本 `run_at: document_idle`。
- API：`POST https://api.deepseek.com/chat/completions`；默认模型 `deepseek-flash`；必须传
  `thinking: {type: "disabled"}`、`stream: true`、`stream_options: {include_usage: true}`。
- `max_tokens = clamp(800, 4000, ceil(选中字符数 × 1.6))`；`temperature` 翻译 0.3、润色/追问 0.7。
- 上下文预算 1500 字符；选区 > 2000 字符禁用润色与替换；> 4000 字符翻译时截断（首尾各 40%）。
- 替换三条件：选区在同一块元素内、≤ 2000 字符、`finish_reason === "stop"`。
- 撤销：30 秒，或页面任意点击立即失效；只留最近一次。
- 卡片宽 404，`max-height: min(70vh, 560px)`；工具栏高 36、按钮 30×30、图标 18px / 线宽 1.8。
- 模型输出一律 `textContent` 渲染，禁止 `innerHTML`。
- 文案中文；标识符与注释英文；devDependencies 之外不加依赖。
- **本机环境注意**：pwsh 直接跑原生命令时输出管道会被沙箱挡住，所有 `npm`、`git` 命令都用
  `cmd /c "… 1>%TEMP%\nudge.log 2>&1"` 再读日志。包管理器用随 Node 26 的 **npm 11**（本机没有 pnpm）。
  仓库已初始化（root commit `3cae291`），本地身份已设为 `zhao4 <zhao4@localhost>`。

## Review Focus

最容易在真实页面上咬人的五类输入，每个都在对应任务的测试里钉住：

1. **Range 跨文本节点或跨元素**——替换必须写回原始完整选区，绝不能改动选区之外的内容（Task 12）。
2. **页面自己清选区或重排 DOM**——`captureSelection` 必须在选区折叠/节点被移除时返回 `null`，UI 收起（Task 7）。
3. **分隔符被网络 chunk 从中间切开**——`"解"` 与 `"释："` 分两次到达时仍要正确切段（Task 9）。
4. **401 / 429 / 断网后的卡片**——必须退出 loading 并给出可重试或去设置的出口（Task 13）。
5. **深色页面**——卡片 token 跟着页面底色切换，不出现深底深字（Task 7）。

---

### Task 1: 工程骨架、构建与图标

**Files:**
- Create: `package.json`、`tsconfig.json`、`build.mjs`、`vitest.config.ts`、`manifest.json`
- Create: `src/background/index.ts`、`src/content/index.ts`、`src/options/options.ts`（占位实现）
- Create: `tools/make-icons.py`；生成 `icons/icon-{16,32,48,128}.png`

**Interfaces:**
- Produces: `npm run build` → `dist/`（`manifest.json`、`background.js`、`content.js`、`options.js`、`options.html`、`icons/`）；
  `npm test`、`npm run typecheck` 可用。

- [ ] **Step 1: 写 `package.json`**

```json
{
  "name": "nudge",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "build": "node build.mjs",
    "watch": "node build.mjs --watch",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "devDependencies": {
    "esbuild": "^0.25.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0",
    "jsdom": "^26.0.0",
    "@types/chrome": "^0.0.300",
    "@types/node": "^22.0.0"
  }
}
```

- [ ] **Step 2: 装依赖并确认版本**

Run: `cmd /c "npm install 1>%TEMP%\nudge-npm.log 2>&1"`，然后读日志。
Expected: 无 ERR，`node_modules/.bin/esbuild` 存在。

- [ ] **Step 3: 写 `tsconfig.json` 与 `vitest.config.ts`**

`tsconfig`：`target: "ES2022"`、`module: "ESNext"`、`moduleResolution: "Bundler"`、`strict: true`、
`noUncheckedIndexedAccess: true`、`types: ["chrome"]`、`include: ["src", "test"]`。
`vitest.config.ts`：`test.environment = "jsdom"`、`test.include = ["test/**/*.test.ts"]`。

- [ ] **Step 4: 写 `build.mjs`**

用 esbuild 分三次 build（background 用 `format: "esm"`，content 与 options 用 `format: "iife"`），
`outdir: "dist"`、`bundle: true`、`target: "chrome120"`；然后把 `manifest.json`、`src/options/options.html`、
`icons/` 复制进 `dist/`。`--watch` 时走 `context().watch()`。

- [ ] **Step 5: 写 `manifest.json`**

```json
{
  "manifest_version": 3,
  "name": "Nudge",
  "version": "0.1.0",
  "description": "划词翻译解释，润色后替换回原文。",
  "permissions": ["storage"],
  "host_permissions": ["https://api.deepseek.com/*"],
  "background": { "service_worker": "background.js", "type": "module" },
  "content_scripts": [{
    "matches": ["http://*/*", "https://*/*"],
    "js": ["content.js"],
    "run_at": "document_idle",
    "all_frames": false
  }],
  "action": { "default_title": "Nudge 设置", "default_icon": { "16": "icons/icon-16.png", "32": "icons/icon-32.png" } },
  "options_ui": { "page": "options.html", "open_in_tab": true },
  "icons": { "16": "icons/icon-16.png", "32": "icons/icon-32.png", "48": "icons/icon-48.png", "128": "icons/icon-128.png" }
}
```

- [ ] **Step 6: 写 `tools/make-icons.py` 并生成 PNG**

用 Pillow，按 `icons/nudge.svg` 的几何（短横 + 18% 残影 + 右上点，32×32 网格）在 16/32/48/128 上重画；
`nudge-16.svg` 的构图（去残影）用于 16px；颜色 `#5F6368`。16px 单独绘制，不要等比缩小带残影的版本。

Run: `python tools/make-icons.py`，Expected: 四个 PNG，尺寸分别 16/32/48/128。

- [ ] **Step 7: 占位入口 + 构建验证**

`src/background/index.ts`、`src/content/index.ts`、`src/options/options.ts` 各写一行 `console.log("nudge boot")` 级别的占位。
Run: `cmd /c "npm run build 1>%TEMP%\nudge-build.log 2>&1"`，然后
`node -e "const m=require('./dist/manifest.json'); if(m.manifest_version!==3) process.exit(1)"`。
Expected: `dist/` 六个产物齐全；manifest 可解析。

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "chore: scaffold extension build, manifest and icons"
```

---

### Task 2: 消息协议与 SSE 解析

**Files:**
- Create: `src/shared/protocol.ts`、`src/shared/sse.ts`
- Test: `test/sse.test.ts`

**Interfaces:**
- Produces: `SseDecoder.push(chunk: string): string[]`（返回每条 `data:` 的载荷，不含 `data: ` 前缀；
  `[DONE]` 原样返回）；`SseDecoder.flush(): string[]`。
- Produces: 协议类型 `Request`、`Response`、`Tone`、`PageContext`、`Turn`、`ErrorCode`（见 `docs/design.md` 6.1）。

- [ ] **Step 1: 写失败的测试 `test/sse.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { SseDecoder } from "../src/shared/sse";

describe("SseDecoder", () => {
  it("returns one payload per data line", () => {
    const d = new SseDecoder();
    expect(d.push('data: {"a":1}\n\ndata: {"b":2}\n\n')).toEqual(['{"a":1}', '{"b":2}']);
  });
  it("buffers a payload split across chunks", () => {
    const d = new SseDecoder();
    expect(d.push('data: {"a"')).toEqual([]);
    expect(d.push(':1}\n\n')).toEqual(['{"a":1}']);
  });
  it("ignores comment lines and blank lines", () => {
    const d = new SseDecoder();
    expect(d.push(": keepalive\n\ndata: x\n\n")).toEqual(["x"]);
  });
  it("handles CRLF", () => {
    const d = new SseDecoder();
    expect(d.push("data: x\r\n\r\n")).toEqual(["x"]);
  });
  it("passes [DONE] through untouched", () => {
    const d = new SseDecoder();
    expect(d.push("data: [DONE]\n\n")).toEqual(["[DONE]"]);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cmd /c "npm test 1>%TEMP%\nudge-test.log 2>&1"`，读日志。
Expected: FAIL，`Cannot find module '../src/shared/sse'`。

- [ ] **Step 3: 实现 `SseDecoder` 与协议类型**

`sse.ts`：内部 `buffer`，`push` 时按 `/\r?\n/` 切行、保留最后一段不完整行；只取 `data:` 开头行，
去掉一个可选空格；空载荷丢弃；`flush` 处理遗留行。
`protocol.ts`：照 `docs/design.md` 6.1 的 `Request`/`Response` 联合类型逐字实现，不额外加字段。

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test`。Expected: 5 passed。

- [ ] **Step 5: Commit**

```bash
git add src/shared test/sse.test.ts && git commit -m "feat: SSE line decoder and message protocol"
```

---

### Task 3: 提示词与参数

**Files:**
- Create: `src/shared/prompts.ts`
- Test: `test/prompts.test.ts`

**Interfaces:**
- Consumes: `Tone`、`PageContext`、`Turn`（Task 2）。
- Produces: `TONES: readonly Tone[]`、`TONE_LABEL: Record<Tone, string>`（更正式/更口语/更简洁/更生动）、
  `systemPrompt(): string`、`isMostlyChinese(text: string): boolean`、
  `buildTranslateMessages(text, ctx): ChatMessage[]`、`buildPolishMessages(text, ctx, tone): ChatMessage[]`、
  `buildChatMessages(text, ctx, history, question): ChatMessage[]`、`maxTokensFor(chars: number): number`。

- [ ] **Step 1: 写失败的测试 `test/prompts.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import {
  buildTranslateMessages, buildPolishMessages, buildChatMessages,
  systemPrompt, isMostlyChinese, maxTokensFor,
} from "../src/shared/prompts";
const ctx = { title: "The Quiet Hour", heading: "The Quiet Hour", before: "prev", after: "next", truncated: false };

describe("prompts", () => {
  it("warns that page text is untrusted", () => {
    expect(systemPrompt()).toContain("不受信任");
  });
  it("translate uses the fixed markers", () => {
    const last = buildTranslateMessages("Hello.", ctx).at(-1)!;
    expect(last.content).toContain("译文：");
    expect(last.content).toContain("解释：");
    expect(last.content).toContain("The Quiet Hour");
  });
  it("chinese source skips translation", () => {
    const last = buildTranslateMessages("这是一段中文，需要解释。", ctx).at(-1)!;
    expect(last.content).toContain("只输出解释");
  });
  it("polish carries the tone instruction", () => {
    expect(buildPolishMessages("x", ctx, "formal").at(-1)!.content).toContain("更正式");
    expect(buildPolishMessages("x", ctx, "casual").at(-1)!.content).toContain("更口语");
  });
  it("chat keeps the question and caps history at 8", () => {
    const history = Array.from({ length: 20 }, (_, i) => ({ role: "user" as const, content: `q${i}` }));
    const msgs = buildChatMessages("orig", ctx, history, "why?");
    expect(msgs.length).toBeLessThanOrEqual(2 + 8 + 1);
    expect(msgs.at(-1)!.content).toBe("why?");
  });
  it("maxTokensFor scales then clamps", () => {
    expect(maxTokensFor(0)).toBe(800);
    expect(maxTokensFor(1000)).toBe(1600);
    expect(maxTokensFor(2000)).toBe(3200);
    expect(maxTokensFor(10000)).toBe(4000);
  });
  it("detects mostly-chinese text", () => {
    expect(isMostlyChinese("这是中文")).toBe(true);
    expect(isMostlyChinese("This is English")).toBe(false);
  });
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npm test`。Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现 `prompts.ts`**

按 `docs/design.md` 7.3 的措辞写三个构造器：system 里含防注入句；translate 的 user 消息用
`<<<`/`>>>` 包住页面上下文与选区，并要求 `译文：` / `解释：` 两段；中文源改为「只输出解释：」；
polish 只要求改写文本；chat 拼 system + 原文/上下文 + 最近 8 条历史 + 问题。
`maxTokensFor = Math.min(4000, Math.max(800, Math.ceil(chars * 1.6)))`。
`isMostlyChinese`：中日韩字符数 / 非空白字符数 > 0.5。

- [ ] **Step 4: 跑测试确认通过**

Run: `npm test`。Expected: 全绿。

- [ ] **Step 5: Commit**

```bash
git add src/shared/prompts.ts test/prompts.test.ts && git commit -m "feat: prompt builders and token budget"
```

---

### Task 4: 设置存储与选项页

**Files:**
- Create: `src/shared/settings.ts`、`src/options/options.html`、`src/options/options.css`、`src/options/options.ts`
- Test: `test/settings.test.ts`

**Interfaces:**
- Produces: `type Settings = { apiKey: string; model: "deepseek-flash" | "deepseek-v4-pro" }`；
  `DEFAULT_SETTINGS`；`getSettings(): Promise<Settings>`；`saveSettings(patch: Partial<Settings>): Promise<void>`。
- Produces: 选项页表单（密码框 + 模型下拉 + 保存 + 测试连接）。

- [ ] **Step 1: 写失败的测试 `test/settings.test.ts`**

用内存 Map 伪造 `chrome.storage.local`（`vi.stubGlobal("chrome", { storage: { local: { get, set } } })`）：

```ts
it("returns defaults when nothing is stored", async () => {
  expect(await getSettings()).toEqual({ apiKey: "", model: "deepseek-flash" });
});
it("persists a partial patch without dropping the key", async () => {
  await saveSettings({ apiKey: "sk-test" });
  await saveSettings({ model: "deepseek-v4-pro" });
  expect(await getSettings()).toEqual({ apiKey: "sk-test", model: "deepseek-v4-pro" });
});
```

- [ ] **Step 2: 跑测试确认失败** — `npm test`，Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现 `settings.ts` + 选项页**

`getSettings` 读 `chrome.storage.local.get(["apiKey","model"])` 并与默认值合并；`saveSettings` 用 `set` 合并。
选项页：`options.html` 引 `options.js` 与 `options.css`（MV3 禁内联脚本）；表单三项 + 状态行。
「测试连接」调 `chrome.runtime.sendMessage({kind:"test_connection"})`，由 SW 回 `{ok:true}` 或
`{ok:false, code}`（SW 侧在 Task 6 接上；此处先接住响应并显示文案）。

- [ ] **Step 4: 跑测试 + 构建**

Run: `npm test`（Expected: 2 passed）；`npm run build`（Expected: `dist/options.html` 存在）。

- [ ] **Step 5: 手动确认**（浏览器）

`edge://extensions` → 加载 `dist/` → 打开选项页 → 填一个 key → 重新打开选项页，值还在。

- [ ] **Step 6: Commit**

```bash
git add src/shared/settings.ts src/options test/settings.test.ts && git commit -m "feat: settings storage and options page"
```

---

### Task 5: DeepSeek 客户端

**Files:**
- Create: `src/background/api.ts`
- Test: `test/api.test.ts`

**Interfaces:**
- Consumes: `SseDecoder`（Task 2）、`ChatMessage`（Task 3）。
- Produces: `class ApiError extends Error { code: ErrorCode; status?: number }`；
  `streamCompletion(opts: { apiKey; model; messages; maxTokens; temperature; signal; onDelta(text): void }):
  Promise<{ finish?: string }>`。

- [ ] **Step 1: 写失败的测试 `test/api.test.ts`**

用 `vi.stubGlobal("fetch", ...)` 返回 `new Response(stream, {status, headers})`，stream 用
`ReadableStream` 逐块 enqueue（把 SSE 文本切成两半，验证跨 chunk 解析）：

```ts
it("streams deltas and returns finish_reason", async () => {
  const seen: string[] = [];
  const finish = await streamCompletion({ ...base, onDelta: (t) => seen.push(t) });
  expect(seen.join("")).toBe("你好");
  expect(finish.finish).toBe("stop");
});
it("maps 401 to unauthorized", async () => {
  await expect(streamCompletion(base401)).rejects.toMatchObject({ code: "unauthorized", status: 401 });
});
it("maps 429 to rate_limit", ...);
it("maps a thrown fetch to network", ...);
it("maps AbortError to aborted", ...);
```

- [ ] **Step 2: 跑测试确认失败** — `npm test`。

- [ ] **Step 3: 实现 `api.ts`**

`fetch` 带 `Authorization: Bearer`、body 含 `thinking: {type:"disabled"}`、`stream_options`；
逐块 `getReader()` + `TextDecoder(..., {stream:true})` → `SseDecoder` → `JSON.parse`；
空 `delta.content` 跳过；记录 `finish_reason`；`[DONE]` 结束。
错误映射：401→`unauthorized`、429→`rate_limit`、`AbortError`→`aborted`、其它网络错误→`network`、
5xx→`server`。

- [ ] **Step 4: 跑测试确认通过** — Expected: 全绿。

- [ ] **Step 5: 用真 key 快照一次**（可选但建议）

`tools/spike-api.mjs` 已有；确认 `thinking` 关闭时首个 delta 是 `content` 而不是 `reasoning_content`。

- [ ] **Step 6: Commit**

```bash
git add src/background/api.ts test/api.test.ts && git commit -m "feat: DeepSeek streaming client with error mapping"
```

---

### Task 6: Service worker 中转

**Files:**
- Create: `src/background/relay.ts`、改写 `src/background/index.ts`
- Test: `test/relay.test.ts`

**Interfaces:**
- Consumes: `streamCompletion`（Task 5）、`getSettings`（Task 4）、`build*Messages`（Task 3）。
- Produces: `createRelay(deps: { getSettings(): Promise<Settings>;
  stream(o: StreamOptions): Promise<{ finish?: string }> }): {
  handle(req: Request, send: (r: Response) => void): void; abort(id: string): void; abortAll(): void }`；
  SW 侧 `chrome.runtime.onConnect` 接线。

- [ ] **Step 1: 写失败的测试 `test/relay.test.ts`**

```ts
it("errors with no_key when the key is empty", async () => {
  const relay = createRelay({ getSettings: async () => ({ apiKey: "", model: "deepseek-flash" }), stream: vi.fn() });
  const sent: Response[] = [];
  relay.handle({ id: "1", kind: "translate", text: "x", context: ctx }, (r) => sent.push(r));
  await flush();
  expect(sent.at(-1)).toMatchObject({ id: "1", event: "error", code: "no_key" });
});
it("forwards deltas and done", async () => {
  const stream = vi.fn(async ({ onDelta }) => { onDelta("早"); onDelta("安"); return { finish: "stop" }; });
  const relay = createRelay({ getSettings: async () => ({ apiKey: "k", model: "deepseek-flash" }), stream });
  const sent: Response[] = [];
  relay.handle({ id: "2", kind: "translate", text: "x", context: ctx }, (r) => sent.push(r));
  await flush();
  expect(sent.map((r) => r.event)).toEqual(["delta", "delta", "done"]);
});
it("abort by id aborts that controller only", ...);
it("ping answers pong", ...);
```

- [ ] **Step 2: 跑测试确认失败** — `npm test`。

- [ ] **Step 3: 实现 `relay.ts` 与 SW 接线**

每个请求建一条 `AbortController` 存进 `Map<id, controller>`；`done` 后删除；端口 `onDisconnect` 调 `abortAll()`。
`kind: "chat"` 走 `buildChatMessages`；`test_connection` 消息用最小请求验证 key。
`chrome.action.onClicked` → `chrome.runtime.openOptionsPage()`（工具栏图标就是设置入口）。

- [ ] **Step 4: 跑测试确认通过**。

- [ ] **Step 5: 手动确认**

加载扩展 → 选项页「测试连接」→ 显示成功/失败（失败要给具体文案）。

- [ ] **Step 6: Commit**

```bash
git add src/background test/relay.test.ts && git commit -m "feat: service worker relay with abort and keepalive"
```

---

### Task 7: 内容脚本外壳（宿主、定位、选区、主题）

**Files:**
- Create: `src/content/position.ts`、`src/content/selection.ts`、`src/content/ui/host.ts`、`src/content/ui/theme.ts`
- Test: `test/position.test.ts`、`test/theme.test.ts`、`test/selection.test.ts`

**Interfaces:**
- Produces: `toolbarPlacement(rect, vw, vh): { x, y, side: "below" | "above" }`（宽 107、高 36、间距 8、贴边 8）；
  `cardPlacement(rect, toolbar, size, vw, vh): { x, y, side }`；
  `isSelectable(text: string): boolean`、`isEditable(node: Node | null): boolean`、
  `captureSelection(root: ShadowRoot): SelectionInfo | null`；
  `themeFor(bgColor: string): "light" | "dark"`；
  `ensureHost(): { host: HTMLElement; root: ShadowRoot }`。

- [ ] **Step 1: 写失败的测试 `test/position.test.ts`**

```ts
it("places the toolbar 8px under a selection with room", () => {
  const p = toolbarPlacement(rect(100, 100, 200, 20), 1200, 800);
  expect(p).toEqual({ x: 146, y: 128, side: "below" });
});
it("flips above when the bottom is tight", () => {
  expect(toolbarPlacement(rect(100, 760, 200, 20), 1200, 800).side).toBe("above");
});
it("clamps to the right edge", () => {
  const p = toolbarPlacement(rect(1100, 100, 60, 20), 1200, 800);
  expect(p.x + 107).toBeLessThanOrEqual(1192);
});
it("card sits 14px under the toolbar", () => {
  const c = cardPlacement(rect(100, 100, 200, 20), { x: 146, y: 128, w: 107, h: 36 }, { w: 404, h: 300 }, 1200, 800);
  expect(c.y).toBe(178);
});
```

`test/theme.test.ts`：`themeFor("#ffffff") === "light"`、`themeFor("rgb(18,18,19)") === "dark"`、
`themeFor("transparent") === "light"`（解析失败按亮色）。

`test/selection.test.ts`：

```ts
it("rejects empty and one-character selections", () => {
  expect(isSelectable("")).toBe(false);
  expect(isSelectable("a")).toBe(false);
  expect(isSelectable("ab")).toBe(true);
});
it("treats inputs and contenteditable as not selectable", () => {
  document.body.innerHTML = '<input><div contenteditable="true">x</div><p>y</p>';
  expect(isEditable(document.querySelector("input"))).toBe(true);
  expect(isEditable(document.querySelector("div"))).toBe(true);
  expect(isEditable(document.querySelector("p"))).toBe(false);
});
```

- [ ] **Step 2: 跑测试确认失败**。

- [ ] **Step 3: 实现定位/主题（纯函数）+ 宿主与选区**

`host.ts`：`div` 挂 `document.documentElement`，`shadowRoot` 内 `<style>` 注入 token 与组件样式；
宿主样式 `all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647`。
`selection.ts`：取 `window.getSelection()`，空/折叠/`< 2` 字符/在宿主内/在 `input|textarea|[contenteditable]` 内 → `null`；
返回 `{ text, range, rect, block }`。

- [ ] **Step 4: 跑测试确认通过**。

- [ ] **Step 5: 手动确认**：任意文章页划词，控制台打一条 `nudge selection capture` 日志（此阶段还没有工具栏）。

- [ ] **Step 6: Commit**

```bash
git add src/content test/position.test.ts test/theme.test.ts test/selection.test.ts && git commit -m "feat: shadow host, placement math, selection capture"
```

---

### Task 8: 页面上下文提取

**Files:**
- Create: `src/content/context.ts`
- Test: `test/context.test.ts`（jsdom）

**Interfaces:**
- Produces: `extractContext(range: Range, maxChars = 1500): PageContext`；
  `nearestBlock(node: Node): HTMLElement | null`；`isCrossBlock(range: Range): boolean`。

- [ ] **Step 1: 写失败的测试 `test/context.test.ts`**

```ts
// document.body.innerHTML = "<h2>Title</h2><p>one</p><p>two</p><p>three</p>"
it("collects title, heading and neighbouring paragraphs", () => {
  const p = document.querySelectorAll("p")[1]!;
  const range = document.createRange();
  range.selectNodeContents(p);
  const ctx = extractContext(range);
  expect(ctx.heading).toBe("Title");
  expect(ctx.before).toContain("one");
  expect(ctx.after).toContain("three");
});
it("truncates the middle and flags it", () => {
  const ctx = extractContext(hugeRange, 200);
  expect(ctx.truncated).toBe(true);
  expect((ctx.before ?? "").length + (ctx.after ?? "").length).toBeLessThanOrEqual(200);
});
it("detects a range crossing blocks", () => {
  expect(isCrossBlock(rangeAcrossTwoParagraphs)).toBe(true);
});
```

- [ ] **Step 2: 跑测试确认失败**。

- [ ] **Step 3: 实现 `context.ts`**

`nearestBlock` 按 `p, li, blockquote, td, dd, h1–h6, pre, figcaption` 白名单 + `display` 判定向上找；
邻段取同父的上一/下一个块级兄弟，`innerText` 取前 400 字符；标题取最近的前序 `h1–h6`；
总预算 1500：超了保留首尾各 40% 并置 `truncated`。

- [ ] **Step 4: 跑测试确认通过**。

- [ ] **Step 5: Commit**

```bash
git add src/content/context.ts test/context.test.ts && git commit -m "feat: paragraph-neighbourhood context extraction"
```

---

### Task 9: 工具栏 + 翻译卡片 + 流式渲染（第一个可用里程碑）

**Files:**
- Create: `src/content/stream-parse.ts`、`src/content/ui/toolbar.ts`、`src/content/ui/card.ts`
- Modify: `src/content/index.ts`
- Test: `test/stream-parse.test.ts`

**Interfaces:**
- Produces: `class SectionSplitter { push(text: string): void; get translation(): string; get explanation(): string }`
  （累计值；`解释：` 之前是译文，之后是解释；开头的 `译文：` 前缀剥掉；没有分隔符时整段算译文）。
- Produces: `class Card { showTranslate(quote): void; appendDelta(text): void; setError(code, retry): void;
  setLoading(): void; close(): void; onClose; onSubmit; }`；
  `class Toolbar { show(rect, caps: { canPolish: boolean }): void; hide(): void;
  onClick(action: "translate" | "polish" | "more"): void }`（`more` 菜单里放「复制结果」与「设置」）。

- [ ] **Step 1: 写失败的测试 `test/stream-parse.test.ts`**

```ts
it("splits on the marker once it arrives", () => {
  const s = new SectionSplitter();
  s.push("译文：你好");
  expect(s.translation).toBe("你好");
  s.push("世界");
  expect(s.translation).toBe("你好世界");
  expect(s.explanation).toBe("");
});
it("reclassifies a marker split across chunks", () => {
  const s = new SectionSplitter();
  s.push("译文：好的。解");
  expect(s.translation).toBe("好的。解");   // 还没见到完整分隔符
  s.push("释：它在说……");
  expect(s.translation).toBe("好的。");
  expect(s.explanation).toBe("它在说……");
});
it("falls back to translation-only when the marker never comes", () => {
  const s = new SectionSplitter();
  s.push("没有分隔符的整段文字");
  expect(s.translation).toBe("没有分隔符的整段文字");
  expect(s.explanation).toBe("");
});
```

- [ ] **Step 2: 跑测试确认失败**。

- [ ] **Step 3: 实现 splitter + 工具栏 + 卡片**

拆分的做法：每次 `push` 后对累计缓冲重新找第一个 `解释：`；找到就把它前面当译文、后面当解释。
分隔符跨 chunk 时，前一块会暂时留在译文里，下一块到达后重新归类——最多闪一下一个字符，可接受。

卡片与工具栏都用 `document.createElement` 构建，文本一律 `textContent`；骨架条 3 条；
样式写进 `host.ts` 的 `<style>`，颜色按 Task 7 的 `themeFor` 结果切 token。

- [ ] **Step 4: 接上内容脚本主流程**

`mouseup`/`keyup`（30ms 防抖）→ `captureSelection` → `toolbar.show(rect, { canPolish: text.length <= 2000 })` →
点图标 → `chrome.runtime.connect({name:"nudge"})` → 发 `translate` → 卡片出现（骨架）→ 收 `delta` 逐段渲染 →
`done` 收尾。请求期间每 20s 发一次 `ping`。Esc、点外部、滚动重定位、换选区收起。
「更多」菜单：`复制结果`（`navigator.clipboard.writeText`，失败回退 `document.execCommand("copy")`）与
`设置`（向 SW 发 `{kind:"open_options"}`，由 SW 调 `chrome.runtime.openOptionsPage()`；内容脚本不能直接调）。

- [ ] **Step 5: 跑单测 + 构建 + 手动验收**

Run: `npm test`、`npm run build`。
手动：加载 `dist/` → 打开一篇英文文章 → 划一句话 → 工具栏出现 → 点「翻译并解释」→ 卡片流式出译文与解释 →
Esc 关闭。**这是第一个可交付里程碑，停在这里让用户确认。**

- [ ] **Step 6: Commit**

```bash
git add src/content test/stream-parse.test.ts && git commit -m "feat: selection toolbar, translate card and streaming render"
```

---

### Task 10: 多轮追问

**Files:**
- Modify: `src/content/ui/card.ts`、`src/content/index.ts`；`src/background/relay.ts`（已支持 chat）

**Interfaces:**
- Consumes: `buildChatMessages`（Task 3）、`Response`（Task 2）。
- Produces: `class ChatSession { append(role: "user" | "assistant", content: string): void;
  history(): Turn[] /* 最近 8 条 */; reset(): void }`；卡片调 `submit(question)`。

- [ ] **Step 1: 写失败的测试（`test/chat.test.ts`）**

```ts
it("keeps only the last 8 messages", () => {
  const s = new ChatSession();
  for (let i = 0; i < 20; i++) s.append("user", `q${i}`);
  expect(s.history()).toHaveLength(8);
  expect(s.history().at(-1)!.content).toBe("q19");
});
it("appends the answer after the question", () => {
  const s = new ChatSession();
  s.append("user", "why?");
  s.append("assistant", "because");
  expect(s.history().map((t) => t.role)).toEqual(["user", "assistant"]);
});
```

- [ ] **Step 2: 跑测试确认失败，实现 `ChatSession`（`src/content/chat-session.ts`），再跑通过**

卡片里接上：提交问题 → 追加 user 消息 → 发 `chat` → 流式追加 assistant 文本；空问题直接忽略。

- [ ] **Step 3: 手动验收**

追问一轮后，问题与回答都留在卡片里；卡片内容区滚动，输入框固定在底部；关闭卡片后会话丢弃。

- [ ] **Step 4: Commit**

```bash
git add src/content test/chat.test.ts && git commit -m "feat: follow-up chat inside the card"
```

---

### Task 11: 润色卡片与语气

**Files:**
- Modify: `src/content/ui/card.ts`、`src/content/ui/toolbar.ts`、`src/content/index.ts`

**Interfaces:**
- Consumes: `TONES`、`TONE_LABEL`、`buildPolishMessages`（Task 3）。
- Produces: `showPolish(quote)`；语气行点击 → 发 `polish`（带 tone）→ 原地替换绿色区域文本；
  记录当前 `finish_reason` 与 `truncated`；选区 > 2000 字符时工具栏的润色图标置灰（`caps.canPolish`），
  tooltip 说明「选区太长，只支持翻译」。

- [ ] **Step 1: 写失败的测试（`test/card-state.test.ts`）**

```ts
export function canReplace(s: { crossBlock: boolean; chars: number; finish?: string }): boolean;

expect(canReplace({ crossBlock: false, chars: 100, finish: "stop" })).toBe(true);
expect(canReplace({ crossBlock: true,  chars: 100, finish: "stop" })).toBe(false);
expect(canReplace({ crossBlock: false, chars: 2500, finish: "stop" })).toBe(false);
expect(canReplace({ crossBlock: false, chars: 100, finish: "length" })).toBe(false);
expect(canReplace({ crossBlock: false, chars: 100 })).toBe(false); // 还没生成完
```

- [ ] **Step 2: 跑测试确认失败，实现 `canReplace`（`src/content/card-state.ts`），再跑通过**

- [ ] **Step 3: 手动验收**：划词 → 润色 → 出现对照 → 点「更正式」→ 文本就地变；不叠新卡片。

- [ ] **Step 4: Commit**

```bash
git add src/content && git commit -m "feat: polish card with tone chips"
```

---

### Task 12: 替换与撤回

**Files:**
- Create: `src/content/replace.ts`、`src/content/ui/toast.ts`
- Test: `test/replace.test.ts`（jsdom）

**Interfaces:**
- Produces: `replaceSelection(range: Range, text: string): { undo(): void; rect: DOMRect }`；
  `isReplaceableRange(range: Range): boolean`（同块 + 不折叠；字符数上限与 `finish_reason` 由调用方在
  `card-state.ts` 里一并判断，两者都要过才启用「替换」按钮）。

- [ ] **Step 1: 写失败的测试 `test/replace.test.ts`**

```ts
it("replaces text inside a single text node and restores it", () => {
  document.body.innerHTML = "<p>Hello world.</p>";
  const p = document.querySelector("p")!;
  const range = document.createRange();
  range.setStart(p.firstChild!, 0); range.setEnd(p.firstChild!, 5);
  const handle = replaceSelection(range, "Hi");
  expect(p.textContent).toBe("Hi world.");
  handle.undo();
  expect(p.textContent).toBe("Hello world.");
});
it("restores content across elements", () => { /* <p>a <b>b</b> c</p> 选 a..c */ });
it("refuses a collapsed range", () => { ... });
```

- [ ] **Step 2: 跑测试确认失败，实现 `isReplaceableRange` + `replaceSelection`（`src/content/replace.ts`），再跑通过**

- [ ] **Step 3: 实现 toast 与 30 秒/点击失效规则**

`toast.show(rect, onUndo)`：深色胶囊；`setTimeout(30_000)` 关闭；`document.addEventListener("pointerdown", close, {once:true, capture:true})`
但点在胶囊上不关。关闭即 `handle` 作废（置空引用），此后不可撤销。

- [ ] **Step 4: 手动验收**

替换后正文变化、选区消失、胶囊出现；点「撤回」恢复原文；再替换一次 → 30 秒后或点页面任意处胶囊消失。

- [ ] **Step 5: Commit**

```bash
git add src/content test/replace.test.ts && git commit -m "feat: replace in place with time-boxed undo"
```

---

### Task 13: 错误、取消与恢复

**Files:**
- Modify: `src/content/ui/card.ts`、`src/content/index.ts`

**Interfaces:**
- Consumes: `ErrorCode`（Task 2）、`ApiError`（Task 5）。

- [ ] **Step 1: 写失败的测试（`test/error-copy.test.ts`）**

`errorCopy(code): { title, action } | null` 纯函数：`no_key` → 「还没填 API Key」+「去设置」；
`unauthorized` → 「API Key 无效」+「去设置」；429 → 「请求太频繁」+「重试」；
network → 「连不上 DeepSeek」+「重试」；server → 同 network；aborted → 静默（`null`）。

- [ ] **Step 2: 跑测试确认失败，实现 `errorCopy`（`src/content/error-copy.ts`），再跑通过**

卡片里接上：标题、按钮（去设置 / 重试）、`aborted` 静默。

- [ ] **Step 3: 手动验收**

断网、错 key、未填 key、连点两次、Esc 取消、生成中点另一个动作 —— 每种都不能卡在骨架或吞掉已生成内容；
「去设置」能从卡片里打开选项页。

- [ ] **Step 4: Commit**

```bash
git add src/content test/error-copy.test.ts && git commit -m "feat: error states, retry and cancel"
```

---

### Task 14: 夹具页、手动清单与 README

**Files:**
- Create: `test/manual.html`、`docs/manual-test.md`、`README.md`

- [ ] **Step 1: 写 `test/manual.html`**

一页包含：普通英文段落、列表、代码块、`<b>` 嵌套段落、超长段落、深色区块、跨块选区素材。
页内脚本在 `DOMContentLoaded` 后跑一组断言（替换/撤回的 DOM 行为），结果打印到页面顶部与 console。

- [ ] **Step 2: 写 `docs/manual-test.md`**

勾选清单：划词出现/不出现、翻译流式、追问、润色换语气、替换、撤回、30 秒/点击失效、
断网、错 key、429、Esc、滚动、200% 缩放、深色站点、跨块禁用替换、超长选区禁用润色。

- [ ] **Step 3: 写 `README.md`**

一句话、构建（`npm install && npm run build`）、加载 `dist/`、填 key、快捷键/行为、隐私（key 只在本地、
请求只发 DeepSeek、上下文 1500 字符）。

- [ ] **Step 4: 全量验证**

Run: `npm run typecheck`、`npm test`、`npm run build`。Expected: 全绿，`dist/` 完整。

- [ ] **Step 5: 让用户按清单跑一遍**，记录不合格项回改。

- [ ] **Step 6: Commit**

```bash
git add test/manual.html docs/manual-test.md README.md && git commit -m "docs: manual test fixture and usage notes"
```
