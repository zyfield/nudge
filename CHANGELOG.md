# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.2] - 2026-12-27

### Added

- The settings page now requires an explicit privacy acknowledgment before Nudge saves an API key or sends
  a request, with a link to the privacy policy. Requests are also blocked in the background when an older
  installation has a key but no recorded acknowledgment.
- `PRIVACY.md` in Chinese and English, describing what is stored locally, what is sent to the configured
  AI endpoint, retention, and Limited Use.
- Edge Add-ons submission packet, 300×300 store logo, and 1280×800 screenshots.
- The manifest now declares `default_locale: zh_CN` and resolves its name and description through
  `_locales/zh_CN`, so the Edge Add-ons Store detects a Simplified Chinese listing.

### Changed

- Custom API endpoints now require HTTPS; only `localhost` and `127.0.0.1` keep plain HTTP for local model
  servers. The optional host permissions were narrowed to match.
- The settings page now explains that the API key is sent to the configured service and that write-for-me
  also sends the field draft and the note.
- Local storage is restricted to trusted extension contexts, so content scripts cannot read the stored API
  key.

### Fixed

- Polish cards now show the selected source text in the 原文 block instead of repeating the action label.
- A previously saved custom plain-HTTP endpoint is kept visible in settings and rejected with a clear error
  instead of silently switching to DeepSeek.
- Write drafts no longer repeat @ mentions already present in the field.

## [0.1.1] - 2026-12-08

### Added

- Write for me can be steered the way polish can: pick more formal, more casual, more concise or more
  vivid before generating, or tap a tone chip on the draft to rewrite it in place without retyping the
  note. Tapping the pressed tone again returns to the neutral voice.
- The API endpoint is now configurable, so any OpenAI-compatible provider can back the extension, not just
  DeepSeek. The address field accepts a bare host, a trailing slash or a pasted `/chat/completions` URL, and
  the model is a free-text field with the two DeepSeek ids as presets, so provider-specific names work too.
  Other origins are requested one at a time when you save, so a default install still only talks to
  `api.deepseek.com`.

### Changed

- Cards no longer show the small hint line under the body (`结合本页上下文，不是逐字直译`, the polish
  reminder and the write reminders). The streaming skeleton, the disabled action button and the error box
  carry the state instead.
- The caret toolbar (「帮我写」 with no text selected) now sits just under the caret line instead of above it,
  so it stays next to the spot the user is writing in. It still flips above when the line is near the bottom
  of the viewport.
- Building from source now requires Node 26.13 or newer. This is a tooling floor, not a runtime one:
  vitest 5 and jsdom 31 dropped older releases. The extension itself still has no runtime dependencies.
- Development dependencies moved to TypeScript 7, vitest 5, jsdom 31 and `@types/node` 26. The shipped
  bundle is unchanged.

### Fixed

- The caret toolbar stays on the caret's line in editors that keep an empty block's caret between elements.
  Alibaba Mail's compose box (RoosterJS) parks it at `(div, 0)`, which has no line box of its own, and the
  fallback anchored on the whole editable — the toolbar ended up at the bottom centre of the compose area,
  a screen away from the caret. It now anchors on the block the caret sits in, at that block's start.
- Insert into a rich editor no longer lands twice. `document.execCommand("insertText")` reports success
  before a model-driven editor has touched the DOM — Figma's comment box (Lexical) does exactly that — and
  the fallback that ran because the text had not appeared yet added a second copy. The command's return
  value now decides; the text-node fallback only runs when it says the command was not available.
- The card no longer disappears when the page moves focus into a hidden input. Figma keeps keyboard
  shortcuts alive with a `readonly`, 1px, off-screen `input.focus-target` and pulls focus there on any
  click outside its comment box, so pressing 「生成」 in the card used to look like a new selection with no
  text, which closed the card and aborted the request. Only a visible, writable field now counts as a
  caret, and a refresh that finds no page selection keeps an open card as long as the text it was opened
  for is still there.
- Write for me takes the output language from the text around the caret instead of `html[lang]`. A localized
  site keeps the interface language there — Azure DevOps serves a `zh-CN` document around English pull
  request text — so a Chinese note on an English page came back as Chinese. The selection, the field's own
  content, the surrounding paragraphs and the title now decide; the declared tag is the fallback when the
  sample is too short to tell.
- Insert and replace now focus the field before writing the value. Editors that re-render on focus from their
  own model were wiping the write: in the Azure DevOps pull-request comment box (a controlled Bolt textarea)
  the card closed and showed 「已插入」 with the field still empty. Undo focuses first for the same reason.
- A write the page still refuses is reported as 「没能插入」 / 「没能替换」 and the card stays open, instead of
  claiming a success that left the page unchanged.

## [0.1.0] - 2026-12-05

First public release.

### Added

- Selection toolbar on any `http`/`https` page: translate and explain a paragraph with page-aware context,
  then keep asking follow-up questions in the same card.
- Polish and replace inside input / textarea / contenteditable: an original-versus-rewrite comparison, tone
  rewrites (more formal, more casual, more concise, more vivid), replace on demand, and a 30-second undo.
- Write for me with the caret in an editable field: a rough note plus page context becomes ready-to-send
  text in the page language, with a draft preview and insert-or-replace.
- Streaming responses from the DeepSeek API with a first-token timeout, cancel and retry.
- API key stored locally in `chrome.storage.local`, with a connection test on the options page.
- Read-only pages fall back to translate only; password fields are never touched.

[Unreleased]: https://github.com/zyfield/nudge/compare/v0.1.2...HEAD
[0.1.2]: https://github.com/zyfield/nudge/releases/tag/v0.1.2
[0.1.1]: https://github.com/zyfield/nudge/releases/tag/v0.1.1
[0.1.0]: https://github.com/zyfield/nudge/releases/tag/v0.1.0
