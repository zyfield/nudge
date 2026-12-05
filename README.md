# Nudge（点拨）

浏览器扩展：在网页上选中一段文字，旁边浮出一个小工具栏——**翻译并解释**；在能编辑的地方
（输入框、textarea、contenteditable）还能**润色并替换**。用 DeepSeek API，个人自用。

![划词菜单](design/menu-mockup.png)

## 安装

```bash
npm install
npm run build
```

然后在浏览器里：

1. 打开 `edge://extensions`（Chrome 是 `chrome://extensions`）。
2. 打开「开发人员模式」→「加载解压缩的扩展」→ 选 `dist/`。
3. 点工具栏的 Nudge 图标打开设置，填入 DeepSeek API Key，点「测试连接」。

> 构建产物在 `dist/`；改了代码要重新 `npm run build`，然后在扩展页点一次「重新加载」。

## 用法

- **翻译并解释**：选中英文段落 → 点第一个图标。给中文译文，并结合页面上下文解释这段在文章里起什么作用。
  底部输入框可以继续追问。
- **润色并替换**：在输入框 / textarea / contenteditable 里选中自己写下的文字 → 点第二个图标。
  先看「原文 / 改写」对照；不满意就点「更正式」「更口语」「更简洁」「更生动」就地重写。
  点「替换」才写回原处，随后 30 秒内（或点页面任意处之前）可撤回。
- 只读页面（文章、说明）只有「翻译」一个按钮：没有可写回的目标，就不给润色。
- 选区跨多个段落、或超过 2000 字符时，替换会被禁用——模型看不全，写回去会删内容。

## 隐私

- API Key 只存在本机 `chrome.storage.local`，内容脚本拿不到，也不会进入日志。
- 请求只发往 `api.deepseek.com`；每次只发送选中的文字与相邻一两段上下文（≤1500 字符）。
- 没有遥测、没有后端、没有账号。

## 开发

```bash
npm test         # 单元测试（vitest + jsdom）
npm run typecheck
npm run build    # 产出 dist/
npm run watch    # 监听构建（本地开发）
npm run serve    # 本地夹具页 http://127.0.0.1:8765/manual.html
```

> 夹具页必须经 http 打开：内容脚本只注入 `http/https`，`file://` 下不会出现工具栏。

设计文档：[docs/design.md](docs/design.md)。手动验收清单：[docs/manual-test.md](docs/manual-test.md)
与夹具页 [test/manual.html](test/manual.html)。

## 已知边界

- 只在 `http/https` 页面工作：PDF、浏览器内置页面、扩展商店没有内容脚本。
- 不处理 iframe 内部的选区。
- 只读页面只提供翻译；润色只在可编辑控件（输入框 / textarea / contenteditable）里出现。
- 不解析 Markdown；模型输出按纯文本渲染。
