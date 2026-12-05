# 帮我写（Write assist）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在可编辑区域（光标或选区）增加「帮我写」：输入中文大意，结合页面上下文生成可直接插入的正文。

**Architecture:** 复用现有 Card 作为对话框与流式结果面板；内容脚本负责选区/光标捕获、UI 与插入，service worker 负责 prompt 组装和流式请求。contenteditable 优先用 `execCommand("insertText")` 写回，input/textarea 沿用 `replaceInControl`。

**Tech Stack:** TypeScript 5、esbuild、vitest + jsdom、@types/chrome；无运行时依赖。

**Spec:** `docs/superpowers/specs/2026-12-05-write-assist-design.md`

## Global Constraints

- Chromium ≥ 120；内容脚本只跑 `http/https`、`all_frames: false`。
- API 参数不变：`thinking: {type:"disabled"}`、`stream: true`、`stream_options.include_usage`。
- `temperature`：翻译 0.3，润色/追问/帮我写 0.7。
- `max_tokens = clamp(800, 4000, ceil(chars × 1.6))`。
- 页面上下文 1500 字符；输入框草稿最多 1500 字符。
- 模型输出一律 `textContent` 渲染，禁止 `innerHTML`。
- 只读页面不出现「帮我写」；password 字段完全不接管。
- 文案中文；标识符与注释英文。
- 本机 npm 命令用 `cmd /c "… 1>%TEMP%\nudge.log 2>&1"` 再读日志。

## Review Focus

1. **折叠光标**：光标在 textarea / contenteditable 里、没有选区时工具栏要出现；只读页面不能出现。
2. **输入时不挡字**：打字过程中工具栏收起，停 700ms 再出现；不能抢焦点。
3. **富文本插入**：Gmail / Jira 的 contenteditable 插入后编辑器模型不能乱；execCommand 不可用时 DOM 兜底。
4. **写错位置**：插入前目标已被改动则不写回；写回后 30 秒内可撤回。
5. **输出语言**：中文大意 + 英文页面要得到英文正文，不是逐字直译。

---

### Task 1: 协议、上下文与提示词

**Files:**
- Modify: `src/shared/protocol.ts`（`PageContext.lang?`、`write` Request）
- Modify: `src/content/context.ts`（lang、main/article h1 兜底）
- Modify: `src/shared/prompts.ts`（`writeSystemPrompt`、`buildWriteMessages`）
- Modify: `src/background/relay.ts`（write 分支）
- Test: `test/prompts.test.ts`、`test/relay.test.ts`、`test/context.test.ts`

**Interfaces:**
- Produces: `pageContext.lang?: string`；`Request` 新增
  `{ id; kind:"write"; gist:string; text:string; context:PageContext; draft?:string }`；
  `buildWriteMessages(gist: string, selection: string, ctx: PageContext, draft?: string): ChatMessage[]`。

- [x] **Step 1: 写失败测试**：write prompt 含「只输出正文」「页面语言」、gist/draft/selection；relay 用 0.7 与 `buildWriteMessages`；`extractContext` 返回 lang，且 main 里的 h1 作为 heading 兜底。
- [x] **Step 2: 跑测试确认失败**。
- [x] **Step 3: 实现协议、context、prompts、relay**。
- [x] **Step 4: 跑测试确认通过**。
- [x] **Step 5: Commit**（`feat: write-assist prompt and protocol`）。

---

### Task 2: 光标捕获与工具栏第三按钮

**Files:**
- Modify: `src/content/selection.ts`（`collapsed`、折叠光标、caret rect、`closestEditable`）
- Modify: `src/content/ui/toolbar.ts`（`onWrite`、`writeBtn`、caps）
- Modify: `src/content/position.ts`（`TOOLBAR_W` 兜底）
- Test: `test/selection.test.ts`、`test/toolbar.test.ts`

**Interfaces:**
- Produces: `SelectionInfo` 增加 `collapsed: boolean`；`captureSelection` 对可编辑折叠光标返回
  `{ text:"", editable:true, collapsed:true, range/control, rect }`；`closestEditable(node): HTMLElement | null`。
- Produces: `ToolbarCaps = { editable; hasSelection; canPolish }`；`ToolbarHandlers.onWrite()`。

- [x] **Step 1: 写失败测试**：textarea / input / contenteditable 折叠光标可捕获；readonly 与只读页面折叠光标返回 null；password 仍 null；工具栏三按钮、光标只显示「帮我写」、只读选区不显示「帮我写」。
- [x] **Step 2: 跑测试确认失败**。
- [x] **Step 3: 实现 selection 与 toolbar**。
- [x] **Step 4: 跑测试确认通过**。
- [x] **Step 5: Commit**（`feat: caret toolbar and write button`）。

---

### Task 3: 插入与撤回

**Files:**
- Modify: `src/content/replace.ts`（`insertAtRange`）
- Modify: `src/content/ui/toast.ts`（可配置文案）
- Test: `test/replace.test.ts`

**Interfaces:**
- Produces: `insertAtRange(range: Range, text: string): UndoHandle | null`（折叠 Range 插入；非折叠 Range
  替换；contenteditable 优先 `execCommand("insertText")`，失败用 DOM）。
- Produces: `Toast.show(root, rect, onUndo, label?)`（默认「已替换」）。

- [x] **Step 1: 写失败测试**：折叠 Range 插入文本并撤回；非折叠 Range 委托替换；execCommand 成功时调用它且撤回调用 undo。
- [x] **Step 2: 跑测试确认失败**。
- [x] **Step 3: 实现插入与 toast 文案**。
- [x] **Step 4: 跑测试确认通过**。
- [x] **Step 5: Commit**（`feat: insert generated text with undo`）。

---

### Task 4: Card 的 write 模式

**Files:**
- Modify: `src/content/ui/card.ts`（`CardMode` 增加 `write`；表单/结果两态）
- Modify: `src/content/ui/host.ts`（write textarea 样式、pen 图标）
- Test: `test/card-dom.test.ts`

**Interfaces:**
- Produces: `CardHandlers.onWriteSubmit(gist: string)`、`onInsertWrite()`；
  `Card.open("write", quote, rect, anchor)` 打开表单；
  `Card.startWriteAnswer(gist)` 切到流式结果；`Card.resultText` 返回写入文本。

- [x] **Step 1: 写失败测试**：打开 write 出现 textarea 与「生成」；输入后点生成回调 gist；`startWriteAnswer` 后 feed 显示草稿，`finish("stop")` 启用「替换 / 插入」并回调；`finish("length")` 禁用；有选区时预填选中文字，抬头提示「替换选中的文字」。
- [x] **Step 2: 跑测试确认失败**。
- [x] **Step 3: 实现 Card write 模式与样式**。
- [x] **Step 4: 跑测试确认通过**。
- [x] **Step 5: Commit**（`feat: write-assist card`）。

---

### Task 5: 内容脚本接线

**Files:**
- Modify: `src/content/index.ts`（write 流程、打字防遮挡、focusin、插入、重试）
- Test: 手动 + 现有 DOM 测试

**Interfaces:**
- Consumes: Task 1–4 的接口。
- Produces: 可编辑光标/选区 → 工具栏；「帮我写」→ 表单（有选区预填）→ 生成 → 替换/插入 → 撤回。

- [x] **Step 1: 接 `onWrite`、`onWriteSubmit`、`onInsertWrite`；`capsFor` 加 `hasSelection`。**
- [x] **Step 2: 光标工具栏出现/收起：`input` 时隐藏并 700ms 后重开；`focusin` 与方向键触发刷新。**
- [x] **Step 3: 写回：control 有选区时 `replaceInControl` 替换选区、无选区时插入光标；DOM 有选区时替换、无选区用折叠 Range 插入；toast「已替换 / 已插入」。**
- [x] **Step 4: 错误重试：`lastRequest.kind === "write"` 重新 `startWriteAnswer` 并重发。**
- [x] **Step 5: 手动验证夹具页；Commit**（`feat: wire write assist into content script`）。

---

### Task 6: 夹具、文档与全量验证

**Files:**
- Modify: `test/manual.html`、`docs/manual-test.md`、`README.md`、`docs/design.md`
- Create: `tools/e2e-write.mjs`（可选，若时间允许）

- [x] **Step 1: 夹具页加一节「帮我写」：空 textarea、contenteditable、带选区的输入框。**
- [x] **Step 2: 手动清单补：光标出现、只读不出现、生成、替换/插入、撤回、截断、打字收起。**
- [x] **Step 3: README / 设计文档补用法与隐私说明。**
- [x] **Step 4: `npm run typecheck`、`npm test`、`npm run build` 全绿。**
- [x] **Step 5: Commit**（`docs: write-assist usage and fixture`）。
