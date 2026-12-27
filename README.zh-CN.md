# Nudge（点拨）

[![CI](https://github.com/zyfield/nudge/actions/workflows/ci.yml/badge.svg)](https://github.com/zyfield/nudge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md) · 中文

浏览器扩展：在网页上选中一段文字，旁边浮出一个小工具栏——**翻译并解释**；在能编辑的地方
（输入框、textarea、contenteditable）还能**润色并替换**。光标落在可编辑区域时，还能用**帮我写**
把一句中文大意写成可直接发送的正文。模型默认走 DeepSeek API，也可以填任何 OpenAI 兼容的服务地址。个人自用。

![选中一段文字后浮出工具栏，卡片给出译文并解释它在文章里起什么作用](docs/screenshots/translate.png)

## 安装

```bash
npm install
npm run build
```

需要 Node 26.13 或更新版本。只有构建工具需要它——扩展本身是打包好的普通 JS，没有运行时依赖。

然后在浏览器里：

1. 打开 `edge://extensions`（Chrome 是 `chrome://extensions`）。
2. 打开「开发人员模式」→「加载解压缩的扩展」→ 选 `dist/`。
3. 点工具栏的 Nudge 图标打开设置，填入 API Key，勾选隐私说明（默认不勾选，旁边的链接是
   [隐私政策](PRIVACY.md)）；不用 DeepSeek 就再填服务地址（如 `https://openrouter.ai/api/v1`）和该
   服务商文档里的模型名，点「测试连接」。第一次换到别的域名时会单独申请该域名的权限。

> 构建产物在 `dist/`；改了代码要重新 `npm run build`，然后在扩展页点一次「重新加载」。

不想自己构建？从 [最新 Release](https://github.com/zyfield/nudge/releases) 下载打包好的 zip，
解压后同样用「加载解压缩的扩展」选中解压出的目录即可。

## 用法

- **翻译并解释**：选中英文段落 → 点第一个图标。给中文译文，并结合页面上下文解释这段在文章里起什么作用。
  底部输入框可以继续追问。
- **润色并替换**：在输入框 / textarea / contenteditable 里选中自己写下的文字 → 点第二个图标。
  先看「原文 / 改写」对照；不满意就点「更正式」「更口语」「更简洁」「更生动」就地重写。
  点「替换」才写回原处，随后 30 秒内（或点页面任意处、开始输入之前）可撤回。
- **帮我写**：把光标放进输入框 / textarea / contenteditable（不选字也可以）→ 点「帮我写」图标。
  有选区时，选中的文字会预填进对话框，可以改；没有选区就写一句想说的话或大意。
  点「生成」后，插件会结合页面上下文与输入框里已有的内容，按页面语言写出正文
  （英文页写英文，中文页写中文，中文大意在英文页会译成英文）。
  先看「草稿」，点「替换」会替换选中的文字（没有选区时是「插入」，写到光标处），随后可撤回。
  和润色一样有语气行：生成前先点「更正式」「更口语」「更简洁」「更生动」，或生成后在草稿下方点一个
  就地重写——不用重新输入大意；再点一次选中的语气回到中性语气。
- 只读页面（文章、说明）只有「翻译」一个按钮：没有可写回的目标，就不给润色和帮我写。
- 可编辑区没选字、只有光标时，工具栏只出现「帮我写」。打字时工具栏会先收起，停一下再出现，免得挡字。
- 选区跨多个段落、或超过 2000 字符时，替换会被禁用——模型看不全，写回去会删内容。

## 隐私

- 保存 API Key 或发出请求前，必须先在设置页勾选隐私说明。完整说明见 [PRIVACY.md](PRIVACY.md)。
- API Key 只存在本机 `chrome.storage.local`，内容脚本拿不到；请求时作为身份验证信息发给设置的服务地址，
  不会进入日志。
- 请求只发往设置里填的服务地址（默认 `api.deepseek.com`）；每次只发送选中的文字、相邻一两段上下文
  （≤1500 字符）；帮我写额外发送输入框里已有的内容（≤1500 字符）和你写下的大意。
- 远程服务地址只接受 HTTPS；`localhost` 和 `127.0.0.1` 是仅有的明文 HTTP 例外。
- 没有遥测、没有后端、没有账号。

## 开发

```bash
npm test         # 单元测试（vitest + jsdom）
npm run typecheck
npm run check    # typecheck + 测试 + 构建，与 CI 一致
npm run build    # 产出 dist/
npm run watch    # 监听构建（本地开发）
npm run serve    # 本地夹具页 http://127.0.0.1:8765/manual.html
npm run screenshots  # 用真实扩展重新生成 docs/screenshots/ 里的截图
```

截图脚本驱动的是 [docs/manual-test.md](docs/manual-test.md) 里起的那个浏览器，先起浏览器再跑。

> 夹具页必须经 http 打开：内容脚本只注入 `http/https`，`file://` 下不会出现工具栏。

设计文档：[docs/design.md](docs/design.md)。手动验收清单：[docs/manual-test.md](docs/manual-test.md)
与夹具页 [test/manual.html](test/manual.html)。

## 已知边界

- 只在 `http/https` 页面工作：PDF、浏览器内置页面、扩展商店没有内容脚本。
- 不处理 iframe 内部的选区。
- 只读页面只提供翻译；润色与帮我写只在可编辑控件（输入框 / textarea / contenteditable）里出现。
- 帮我写会带上页面标题、最近标题、前后段与输入框草稿；Jira 工单正文若离评论框很远，可能抓不到。
- 模型是自由文本；两个 DeepSeek 型号只是预设，填服务商文档里的名字即可（`openai/gpt-4o-mini`、
  `deepseek-chat`……），名字写错会得到服务商返回的错误。
- 关闭思考这类 DeepSeek 专有参数只发给 `api.deepseek.com`；其他服务商收到的是标准 OpenAI 兼容请求体。
- 富文本编辑器（Gmail / Jira）的插入优先走浏览器的编辑命令；极少数编辑器会在重渲染时覆盖插入结果。
- 不解析 Markdown；模型输出按纯文本渲染。
- 同一张卡片最多保留最近 8 轮追问。

## 许可证

[MIT](LICENSE)
