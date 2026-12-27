# Nudge Edge 商店上架准备 · 设计

日期：2026-12-27
状态：已由用户确认

## 目标

把 Nudge 从当前 0.1.1 本地/GitHub 发布状态，准备成可以提交到 Microsoft Edge Add-ons 的 0.1.2：

- 用户在发送网页内容前，在扩展界面里看到清楚的隐私说明并主动同意；
- 有一份可公开访问、与扩展行为一致的隐私政策；
- 自定义服务地址默认只走 HTTPS，本机回环地址保留 HTTP 以支持 Ollama；
- 存储的 API Key 不再对内容脚本可读；
- 生成 Edge 上架需要的图标、截图、中文 listing 文案和后台填写材料；
- 产出可上传的 zip，先只在本地准备，不推送、不打 tag。

## 非目标

- 本次不提交 Chrome Web Store，也不适配 Firefox/Safari；
- 不新增登录、后端、遥测、演示模式或假响应；
- 不改变翻译、润色、帮我写的现有交互和提示词；
- 不把审核用 API Key 写进仓库、扩展包或公开页面。

## 约束

- 扩展界面是中文，本次 Edge listing 也按简体中文准备；
- 真实扩展生成截图，不用合成设计稿冒充运行界面；
- 版本号在 `manifest.json` 和 `package.json` 同步升到 0.1.2，CHANGELOG 记录变更；
- 商店上传包是 `dist/` 内容的 zip，`manifest.json` 位于压缩包根目录；
- 审核 Key 由用户单独创建并只在 Partner Center 的 Notes for certification 中填写。

## 方案与取舍

### 用户同意

选：设置页的必选复选框 + 后台请求检查。

- 复选框默认不勾选，旁边放隐私政策链接；未勾选时不能保存设置，也不能测试连接。
  文案说明使用翻译、润色、帮我写或继续追问时，选中的文字、相邻上下文、输入框草稿和备注会发送到用户配置的服务地址；API Key 只保存在本机并随请求发送给该地址。
- 发送请求前后台再检查一次，旧安装里已有 Key 但未同意也不会发出请求，卡片提示去设置。
- 不选首次划词弹窗或全屏欢迎页：设置页是填 API Key 的必经入口，这个位置更少打断阅读；
  如果审核要求更醒目的首次启动披露，再升级为首次启动卡片。

### 隐私政策托管

选：仓库根目录 `PRIVACY.md`，公开 URL 使用
`https://github.com/zyfield/nudge/blob/main/PRIVACY.md`。

- 零新增基础设施，设置页、Edge 隐私页和 README 共用同一个地址。
- 不选单独做 GitHub Pages 站点：本次没有品牌站需求，GitHub 公开文件已满足商店的可访问 URL。

### 自定义服务地址

选：只允许 HTTPS，`localhost` / `127.0.0.1` 保留 HTTP。

- 本地 Ollama 继续可用；远程明文传输被拒绝。
- manifest 的 `optional_host_permissions` 同步收窄为 HTTPS 通配 + 两个本机 HTTP 域名。

### 存储权限

选：后台启动时把 `chrome.storage.local` 设为仅可信上下文可读。

- 内容和设置仍由后台/设置页读写，内容脚本不用直接访问 storage。
- 与 README 和隐私政策里“内容脚本读不到 Key”的表述保持一致。

### 审核用 API Key

选：用户单独创建限额 Key，提交审核时粘贴到 Partner Center 的 Notes for certification。

- 不进 zip、源码、manifest、README 或公开 listing。
- 审核完成并上架后再撤销；不选在扩展里内置 Key 或做演示模式。

## 交付物

- 代码：同意设置与拦截、隐私政策链接、HTTPS 限制、storage 访问级别、文案修正；
- `PRIVACY.md`（中英双语）；
- Edge 图标与 3 张 1280×800 截图；
- `docs/edge-store.md`：后台字段、中文 listing、权限理由、数据使用答案、审核备注模板；
- `nudge-0.1.2.zip`；
- 更新后的 README、CHANGELOG、版本号和单元测试。
