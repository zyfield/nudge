# Nudge 隐私政策

生效日期：2026-12-27
最后更新：2026-12-27

Nudge（“本扩展”）是一个在网页中提供翻译解释、润色和代写功能的浏览器扩展。本政策说明本扩展在本机保存什么、何时读取网页内容，以及这些内容会发送到哪里。

## 本机保存的数据

本扩展使用浏览器的 `chrome.storage.local` 保存：

- 你填写的 API Key；
- 你配置的服务地址（默认 `https://api.deepseek.com`）；
- 模型名称；
- 你已同意本政策的版本号。

这些数据保存在你的浏览器资料中，开发者无法读取。删除扩展或清除扩展数据会移除这些本地数据；你也可以在设置页清空 API Key 并保存。

## 何时读取和发送网页内容

只有当你主动使用翻译、润色、帮我写、继续追问或“测试连接”时，本扩展才会处理相应数据。“测试连接”只发送一段测试请求，不发送网页内容。

使用时，本扩展会把生成结果所需的文本发送到你配置的服务地址，可能包括：

- 你选中的文字或正在编辑的文字；
- 附近的段落、所在小标题、页面标题和页面语言；
- 输入框或可编辑区域里已有的内容（草稿）；
- 你在“帮我写”里写的大意、继续追问的问题，以及卡片里最近的对话；
- API Key，作为请求的身份验证信息。

这些内容可能包含你键入的个人通信（例如输入框草稿、备注和追问）；它们只在生成你请求的结果时发送给你配置的服务地址。

超出长度上限的内容会被截断；本扩展不会把这些内容写入扩展的本地存储，也不会把它们发送给开发者或广告商。

## 数据发送到哪里

请求由你的浏览器直接发送到你在设置中配置的服务地址。默认是 DeepSeek（`https://api.deepseek.com`）；你也可以配置其他 OpenAI 兼容服务或本机模型服务。

开发者不运营接收这些请求的后端服务器，不会收到、查看或保存你的 API Key、选中文字、草稿或对话。你选择的服务商如何处理这些数据，受该服务商自己的隐私政策约束。

## 加密与安全

远程服务地址只接受 HTTPS；只有本机回环地址 `localhost` / `127.0.0.1` 保留 HTTP，用于本地模型服务。API Key 只保存在本机，并在你发起请求时作为请求的身份验证信息发送给上述服务地址。后台会把 `chrome.storage.local` 限制为仅扩展的可信上下文可读，内容脚本不能读取 API Key。

## 你的选择

首次保存设置前，你必须在设置页主动勾选隐私说明；未勾选时本扩展不会保存设置，也不会发出 API 请求。没有同意版本的已有 API Key 同样会被后台拦截。

你可以随时在设置页更换或清空 API Key、更换服务地址；删除扩展或清除扩展数据可以移除本机保存的设置并撤回同意。服务商侧的数据删除请按照该服务商的隐私政策操作。

## 保留期限

本扩展不保留请求内容；本机设置会一直保留到你在设置页修改、清除扩展数据或卸载扩展。服务商是否保留请求日志、保留多久，由其自身政策决定。

## 无遥测、广告或出售

本扩展没有遥测、分析、广告、账号或开发者后端。开发者不会出售用户数据，也不会把用户数据用于广告、画像或与本扩展功能无关的目的。

## Limited Use

本扩展对从浏览器扩展 API 和网页获得的信息的使用，仅限于提供上述用户可见功能。本扩展不会出售这些信息，不会将其用于广告或与功能无关的目的，也不会将其用于判断信用状况；除为生成你请求的结果而发送给你配置的服务地址，或法律要求外，不会向其他方转移这些信息。

## 政策变更

本政策更新时，我们会修改本页顶部的日期。涉及数据处理方式的重大变更，我们会同时更新设置页中的说明，并在必要时要求你重新确认。

## 联系我们

隐私问题请通过 GitHub Issues 联系：<https://github.com/zyfield/nudge/issues>。

---

# Nudge Privacy Policy

Effective: 2026-12-27
Last updated: 2026-12-27

Nudge (the "Extension") is a browser extension that translates and explains selected web text, rewrites selected text, and helps you write in editable fields. This policy explains what is stored on your device, when web content is read, and where that content is sent.

## Data stored on your device

The Extension stores the following in the browser's `chrome.storage.local`:

- the API key you enter;
- the service endpoint you configure (default `https://api.deepseek.com`);
- the model name;
- the version of this policy you have acknowledged.

This data remains in your browser profile and is not readable by the developer. Uninstalling the Extension or clearing its extension data removes it; you can also clear the API key field in settings and save.

## When web content is read and sent

The Extension processes data only when you actively use translate, polish, write-for-me, follow-up chat, or "Test connection". "Test connection" sends only a short test request and no web content.

To generate the result you requested, the Extension may send the following to the service endpoint you configured:

- selected or edited text;
- nearby paragraphs, the current heading, the page title, and the page language;
- existing content (draft) in an input, textarea, or editable field;
- your writing note, follow-up questions, and recent conversation turns in the card;
- your API key, as request authentication information.

This content may include personal communications you type (for example, field drafts, notes, and follow-up questions). It is sent only to the service endpoint you configure to generate the result you requested.

Text beyond length limits is truncated. The Extension does not persist request content to extension storage and does not send it to the developer or to advertisers.

## Where data goes

Requests go directly from your browser to the endpoint you configure in settings. The default is DeepSeek (`https://api.deepseek.com`); you may configure another OpenAI-compatible service or a local model server.

The developer does not operate a backend that receives these requests and does not receive, view, or store your API key, selected text, drafts, or conversations. How the provider you choose handles the data is governed by that provider's own privacy policy.

## Encryption and security

Remote endpoints must use HTTPS. Plain HTTP is accepted only for the loopback addresses `localhost` and `127.0.0.1`, for local model servers. The API key is stored locally and sent to the configured endpoint as authentication information when you make a request. The background worker restricts `chrome.storage.local` to trusted extension contexts, so content scripts cannot read the API key.

## Your choices

Before saving settings, you must actively check the privacy acknowledgment on the settings page. Without it, the Extension will not save settings or make API requests. An existing API key without a recorded consent version is also blocked by the background worker.

You can change or clear the API key or endpoint at any time in settings. Uninstalling the Extension or clearing its extension data removes locally stored settings and withdraws consent. For deletion of data held by the provider, follow that provider's privacy policy.

## Retention

The Extension does not retain request content. Local settings remain until you change them, clear extension data, or uninstall the Extension. Whether and how long a provider retains request logs is governed by that provider's own policy.

## No telemetry, advertising, or sale

The Extension has no telemetry, analytics, advertising, account, or developer backend. The developer does not sell user data and does not use it for advertising, profiling, or any purpose unrelated to the Extension's features.

## Limited Use

The Extension's use of information received from browser extension APIs and web pages is limited to providing the user-facing features described above. It does not sell this information, use it for advertising or unrelated purposes, or use it to determine creditworthiness. It transfers the information only to the service endpoint you configure to produce the result you requested, or as required by law.

## Changes

When this policy changes, we will update the date at the top of this page. For material changes to data handling, we will also update the settings-page explanation and, where needed, ask you to acknowledge again.

## Contact

For privacy questions, contact us through GitHub Issues: <https://github.com/zyfield/nudge/issues>.
