# Nudge · Microsoft Edge Add-ons 提交材料

版本：0.1.2
整理日期：2026-12-27
适用包：`nudge-0.1.2.zip`

这份文档是 Partner Center 的填写底稿。审核 Key 只放在最后的 Notes for certification 里，不要写进 zip、源码、README、商店 listing 或本文件。

## 提交前先做三件事

1. 把包含 `PRIVACY.md` 的 `main` 推到 GitHub，确认这个地址公开可打开：
   <https://github.com/zyfield/nudge/blob/main/PRIVACY.md>
2. 在 DeepSeek 后台单独创建一个审核专用 API Key，只留少量余额；审核结束后删除。
3. 在 Partner Center 新建扩展，上传 `nudge-0.1.2.zip`。包内只应有 `dist/` 内容，`manifest.json` 在压缩包根目录。

## 1. 包的素材

| 用途 | 文件 |
| --- | --- |
| 扩展包 | `nudge-0.1.2.zip` |
| Edge 商店 logo（300×300） | `docs/store/edge/logo-300.png` |
| 截图：翻译解释（1280×800） | `docs/store/edge/screenshot-translate.png` |
| 截图：润色替换（1280×800） | `docs/store/edge/screenshot-polish.png` |
| 截图：帮我写（1280×800） | `docs/store/edge/screenshot-write.png` |

截图由真实扩展在 Edge 中跑出来，来源页面在 `docs/store/edge/demo.html`，生成脚本是 `tools/store-screenshots.mjs`。

## 2. Partner Center 步骤

### 2.1 Availability

- 自己用或只给拿到链接的人用：Visibility 选 **Hidden**；想公开搜索到就选 **Public**。
- Markets 默认全部即可。

### 2.2 Properties

| 字段 | 填写 |
| --- | --- |
| Category | Productivity |
| Website | `https://github.com/zyfield/nudge` |
| Support contact detail | `https://github.com/zyfield/nudge/issues` |
| Mature content | 不勾选 |

### 2.3 Privacy

#### Single purpose

```text
Nudge is a browser-extension assistant for reading and writing on web pages. When the user selects text, it translates and explains the selection with page context; in editable fields, it rewrites selected text or drafts new text. Every action is started by the user.
```

#### Permission justification

页面有两个字段，各限 1000 字符，分别填：

##### storage justification

```text
Persists the user's API key, configured API endpoint, model name, and privacy-consent version locally in chrome.storage.local. Required so these settings and the consent choice survive browser restarts. It does not store browsing history, analytics, or page content.
```

##### Host permission justification

```text
https://api.deepseek.com/* is the default AI endpoint; user-initiated requests send selected or edited text and nearby context there to generate translations, rewrites, and drafts.

optional_host_permissions (https://*/*, http://localhost/*, http://127.0.0.1/*) are requested per origin only when the user saves a custom OpenAI-compatible endpoint. Remote endpoints must be HTTPS; plain HTTP is limited to loopback addresses for local model servers such as Ollama.

content_scripts matches http://*/* and https://*/* are required to detect selections and editable fields on arbitrary web pages and show the selection/caret toolbar locally. No data is sent until the user clicks an action. It is not injected into browser-internal pages, PDFs, extension pages, or iframes (all_frames is false).
```

#### Are you using remote code?

选 **No**。

```text
No. All extension JavaScript is bundled in the package. The extension calls the configured AI API only for generated text, not for executable code; model responses are rendered as plain text.
```

#### Data usage

勾选：

- **Website content** — selected or edited text from web pages, nearby paragraphs, page title, and heading.
- **Personal communications** — the field draft, writing note, follow-up questions, and recent conversation turns the user types and sends to the provider.
- **Authentication information** — the API key the user enters. It is stored locally and sent only to the service endpoint the user configured as request authentication.

如果 Partner Center 的标签与上面不同，把所有描述这些用户输入或发送内容的选项都勾上。不要勾选与功能无关的数据类型（位置、健康、财务、浏览历史等）。下面这些认证项如显示，应如实勾选：

- Data is not sold to third parties.
- Data is not used or transferred for purposes unrelated to the extension's single purpose.
- Data is not used for personalized advertising or profiling.
- Data is not used to determine creditworthiness.
- Data is transferred only to the user-configured service endpoint to generate the requested result, or as required by law.

#### Privacy policy

```text
https://github.com/zyfield/nudge/blob/main/PRIVACY.md
```

## 3. Store listing（中文）

### 3.1 基本信息

| 字段 | 填写 |
| --- | --- |
| Extension name | Nudge（来自 manifest，上传后自动带出） |
| Short description | 划词翻译解释，润色或帮我写后写回页面。（来自 manifest） |
| Language | Partner Center 目前只会显示一个 **English (United States)** 行；把下面的中文内容填到这一行即可 |
| Category | Productivity |
| Website | `https://github.com/zyfield/nudge` |
| Support | `https://github.com/zyfield/nudge/issues` |

> 为什么只显示 English (United States)：当前 manifest 没有使用 `_locales` / `__MSG_*__` 占位符，也没有 `default_locale`，Partner Center 按默认英文识别出一个语言行。扩展界面仍然是中文。
>
> 这不会阻止中文用户安装或通过链接打开扩展，只要 Visibility 是 Public、Markets 包含中国即可。但当前无法在 Partner Center 添加独立的 zh-CN listing，中文搜索词只能填在这一个 en-US 行里，不能保证中文搜索的可发现性/排序。要稳定覆盖中文搜索，需要做 `_locales/zh_CN` + `default_locale: "zh_CN"`、把 manifest 的 name/description 改成 `__MSG_*__`，升版本并重新上传审核。

### 3.2 Detailed description

```text
Nudge 是一个只在网页里出现的 AI 阅读和写作助手。选中一段文字，旁边会出现一个小工具栏：点一下，就能得到中文译文和结合页面上下文的解释，还可以在卡片里继续追问。

在输入框、textarea 或 contenteditable 里，你可以选中自己写下的文字，让 Nudge 润色并给出“原文 / 改写”对照，确认后再替换回原处；也可以把光标放在输入框里，用一句中文大意或已有草稿生成可直接发送的正文，再插入或替换。支持更正式、更口语、更简洁、更生动几种语气，替换和插入都有 30 秒撤回。英文页面会写英文，中文页面会写中文。

Nudge 默认使用 DeepSeek API，也可以配置任意 OpenAI 兼容服务地址；本地 Ollama 也支持。扩展不提供服务商账号，你需要填写自己的 API Key。Key 只保存在本机，内容只发送到你配置的服务地址。

Nudge 只在 http/https 页面工作，不注入浏览器内置页面、PDF 或 iframe。首次保存设置前需要阅读并勾选隐私说明。没有遥测、广告、开发者后端或账号。
```

### 3.3 Assets

| 字段 | 文件 / 值 |
| --- | --- |
| Extension logo | `docs/store/edge/logo-300.png` |
| Screenshots | 依次上传 `screenshot-translate.png`、`screenshot-polish.png`、`screenshot-write.png` |
| Small promotional tile | 本次不提供（可选） |
| Large promotional tile | 本次不提供（可选） |
| YouTube video URL | 留空 |

### 3.4 Search terms

最多 7 个词/短语，每个不超过 30 个字符：

```text
翻译
划词翻译
润色
写作助手
DeepSeek
网页翻译
AI 写作
```

## 4. Notes for certification

在最后点击 **Publish** 后出现的 **Submit your extension** 页面，把下面内容贴进 **Notes for certification**，并把占位符替换成审核专用 Key。不要把 Key 放进其他字段。

```text
REVIEW API KEY: [在此粘贴审核 Key]
Default endpoint: https://api.deepseek.com
Default model: deepseek-flash

Nudge is a Chromium MV3 extension with a Simplified-Chinese UI. It needs a user-supplied DeepSeek API key to make requests. Please use the dedicated review key above; it has a small balance and will be revoked after review.

Setup:
1. Install the extension, then click the Nudge toolbar icon to open the settings page.
2. Paste the review key into the API Key field.
3. Tick the privacy-acknowledgment checkbox (unchecked by default) and click 保存 (Save).
4. Click 测试连接 (Test connection). Expected status: 连接成功.

Translate:
5. Open https://example.com in a top-level tab. Select the paragraph, then click 翻译并解释. A card should stream a Chinese translation and explanation.

Polish and write-for-me:
6. Open https://httpbin.org/forms/post. Use the top-level "Delivery instructions" textarea, not the page title or an iframe.
7. Select a sentence inside that textarea, then click 润色并替换. The card shows 原文 / 改写 and a 替换 button.
8. Put the caret in the same textarea, click 帮我写, enter a short Chinese note such as "谢谢对方的解释，说明我们下周三才能上线。", click 生成, wait for 草稿, then click 插入.

Notes:
- The content script runs only in the top-level frame (all_frames is false); iframes, PDFs, browser-internal pages, and the extension store are intentionally unsupported.
- Requests go only to the endpoint configured in Settings. The API key is sent in the Authorization header.
- Before the privacy checkbox is ticked, Save and Test connection must be refused and no network request should be made.
- The review key is not part of the extension package and will be revoked after review.
```

## 5. 提交前检查

- [ ] `nudge-0.1.2.zip` 的 `manifest.json` 在根目录，版本是 0.1.2，包内没有 `key.txt` 或 `.tmp`。
- [ ] `PRIVACY.md` 已推到公开仓库，设置页、README、Edge 隐私页三处 URL 一致。
- [ ] logo 300×300，三张截图都是 1280×800。
- [ ] 审核 Key 是单独创建的，少量余额，已经贴进 Notes for certification。
- [ ] 提交后等审核通过并上架，再删除审核 Key。
