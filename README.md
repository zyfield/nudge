# Nudge

[![CI](https://github.com/zyfield/nudge/actions/workflows/ci.yml/badge.svg)](https://github.com/zyfield/nudge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A browser extension that shows up only where you are reading. Select a paragraph on any page and a tiny
toolbar appears next to it: **translate & explain**. In fields you can edit (input, textarea,
contenteditable) it can also **polish & replace**, and with the caret resting in an editable area,
**write for me** turns a rough Chinese note into text you can send. Powered by the DeepSeek API, or by any
OpenAI-compatible endpoint you point it at. Built for personal use.

[中文说明](README.zh-CN.md)

![Selecting a paragraph shows the toolbar; the card translates it and explains what it does in the article](docs/screenshots/translate.png)

## Install

```bash
npm install
npm run build
```

Requires Node 26.13 or newer. Only the build tooling needs it — the extension itself is plain bundled
JavaScript with no runtime dependencies.

Then in your browser:

1. Open `edge://extensions` (`chrome://extensions` in Chrome).
2. Turn on **Developer mode** → **Load unpacked** → select `dist/`.
3. Click the Nudge toolbar icon to open the settings page, paste your API key, tick the privacy
   acknowledgment (unchecked by default; the [privacy policy](PRIVACY.md) is linked next to it), and — if
   you are not using DeepSeek — fill in the provider's base URL (e.g. `https://openrouter.ai/api/v1`) and
   the model id it documents. Then press **Test connection**. The first save to another origin asks for
   access to that domain only.

> The build output lives in `dist/`. After changing code, run `npm run build` again and hit **Reload** on
> the extensions page.

Prefer not to build? Grab the zipped extension from the
[latest release](https://github.com/zyfield/nudge/releases) and unzip it, then load the unzipped folder
the same way.

## Usage

- **Translate & explain** — select an English paragraph → click the first icon. You get a Chinese
  translation plus an explanation of what the passage does in the surrounding article. The input box at
  the bottom of the card lets you keep asking follow-up questions.
- **Polish & replace** — select text you wrote inside an input / textarea / contenteditable → click the
  second icon. Review the original-versus-rewrite comparison, and steer it in place with **more formal**,
  **more casual**, **more concise**, **more vivid**. Nothing is written back until you press **Replace**,
  and you can undo for 30 seconds afterwards (or until you click elsewhere on the page, or start typing).
- **Write for me** — put the caret in an input / textarea / contenteditable, with or without a selection →
  click the **write** icon. If there is a selection, it is pre-filled into the dialog and stays editable;
  otherwise just describe what you want to say. Press **Generate** and the extension uses the page context
  and whatever is already in the field to write in the page's language (English page → English, Chinese
  page → Chinese, a Chinese note on an English page is translated to English). Review the **draft**, then
  **Replace** swaps it for the selected text, or **Insert** puts it at the caret if nothing was selected.
  Like polish, the draft has tone chips — **more formal**, **more casual**, **more concise**, **more vivid**.
  Pick one before generating, or tap a chip on the draft to rewrite it in place without retyping the note;
  tap the pressed tone again to go back to the neutral voice. Undo works the same way.
- Read-only pages (articles, docs) only get the translate button: no writable target means no polish and
  no write assist.
- With the caret in an editable field and nothing selected, the toolbar shows only **write**. While you
  type, the toolbar tucks itself away and comes back once you pause, so it never covers your text.
- A selection that spans multiple blocks or exceeds 2000 characters disables replace — the model cannot
  see all of it, and writing back would delete content.

## Privacy

- Before Nudge saves a key or sends a request, you must tick the privacy acknowledgment on the settings
  page. The full notice is in [PRIVACY.md](PRIVACY.md).
- The API key is stored only in `chrome.storage.local` on this machine. Content scripts cannot read it. It
  is sent to the configured service endpoint as authentication information when you make a request, and
  never reaches a log.
- Requests go to the endpoint configured in settings — `api.deepseek.com` by default — and nowhere else.
  Each one sends the selected text plus one or two adjacent paragraphs (≤1500 characters). Write-for-me
  additionally sends the draft already in the field (≤1500 characters) and the note you typed.
- Remote service endpoints must use HTTPS; `localhost` and `127.0.0.1` are the only plain-HTTP exceptions.
- No telemetry, no backend, no account.

## Development

```bash
npm test         # unit tests (vitest + jsdom)
npm run typecheck
npm run check    # typecheck + tests + build, the same thing CI runs
npm run build    # emits dist/
npm run watch    # rebuild on change (local development)
npm run serve    # local fixture page at http://127.0.0.1:8765/manual.html
npm run screenshots  # regenerate docs/screenshots/ from the real extension
```

The screenshot task drives the browser that [docs/manual-test.md](docs/manual-test.md) starts, so start
that one first.

> The fixture page must be opened over http: content scripts only inject into `http`/`https` pages, so the
> toolbar never appears under `file://`.

Design notes live in [docs/design.md](docs/design.md) (Chinese). The manual acceptance checklist is
[docs/manual-test.md](docs/manual-test.md), with the fixture page at [test/manual.html](test/manual.html).

## Known limitations

- Only works on `http`/`https` pages: no content script in PDFs, browser built-in pages, or the extension store.
- Selections inside iframes are ignored.
- Read-only pages only get translate; polish and write assist appear only in editable controls
  (input / textarea / contenteditable).
- Write-for-me sends the page title, recent headings, surrounding paragraphs and the draft in the field;
  a Jira issue body that sits far away from the comment box may not be captured.
- The model field is free text. The two DeepSeek ids are only presets; paste whatever id your provider
  documents (`openai/gpt-4o-mini`, `deepseek-chat`, ...). A wrong id comes back as a provider error.
- DeepSeek-only request options (turning off thinking) are sent only to `api.deepseek.com`; other providers
  get a plain OpenAI-compatible body.
- In rich text editors (Gmail, Jira) insertion prefers the browser's editing commands; a rare editor may
  overwrite the inserted text when it re-renders. Editors that keep their own history — Figma's comment box
  does — also ignore the undo the chip asks for, so there the text stays after 「撤回」.
- Markdown is not parsed; model output is rendered as plain text.
- A card keeps the last 8 turns of follow-up conversation.

## License

[MIT](LICENSE)
