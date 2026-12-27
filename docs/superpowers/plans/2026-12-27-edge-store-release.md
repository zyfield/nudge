# Nudge Edge Store Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare Nudge 0.1.2 for Microsoft Edge Add-ons submission with explicit privacy consent, an accurate privacy policy, HTTPS-only remote endpoints, restricted local storage access, store assets, and a clean upload zip.

**Architecture:** Keep the existing MV3 structure. Add a versioned consent value to the shared settings contract, gate both relayed requests and the connection test in the background service worker, and require the same acknowledgment in the options page. Keep the developer machine's API key out of every checked-in and packaged artifact.

**Tech Stack:** TypeScript, esbuild, Vitest + jsdom, Chrome extension MV3 APIs, Edge CDP helpers, Python Pillow for raster assets.

**Spec:** `docs/superpowers/specs/2026-12-27-edge-store-release-design.md`

## Global Constraints

- Version is `0.1.2` in `manifest.json`, `package.json`, and the top-level `package-lock.json` package entries.
- `PRIVACY_VERSION = 1`; `PRIVACY_POLICY_URL = "https://github.com/zyfield/nudge/blob/main/PRIVACY.md"`.
- Consent is never pre-checked for a new installation. Saving settings without it must not write storage, prompt for host permission, or send a request.
- Remote custom base URLs must be HTTPS. Only `http://localhost` and `http://127.0.0.1` keep HTTP.
- `chrome.storage.local` is restricted to trusted extension contexts by the background worker.
- Edge listing language is Simplified Chinese. Screenshots are 1280x800. Store logo is 300x300.
- Package file is `nudge-0.1.2.zip` at repository root; `manifest.json` is at archive root; no `.gitkeep`, source, `key.txt`, or local API key may be inside.
- Do not push, tag, or bind any real API key into the repository, extension package, public listing, or docs. The review key is only pasted by the user into Partner Center's Notes for certification.
- Existing translation/polish/write behavior and prompt copy stay unchanged except for the privacy gate and accurate disclosure copy.

## Review Focus

- An existing profile has a stored API key but no consent version: translate, polish, write, chat, and Test connection must all refuse without calling the network and must lead the user to settings.
- A first-time user clicks Save with the consent box unchecked: no key is saved, no origin permission prompt appears, and the status explains why. Clicking Save after checking it persists version 1.
- A custom remote `http://` endpoint is rejected, while `https://` and loopback HTTP still work.
- A content script or page script cannot read the stored key after the background worker starts; the options page and background can still read/write settings.
- The uploaded zip and reviewer flow have no hidden dependency on the local `key.txt`, and the public privacy URL and 1280x800 screenshots are valid after the user pushes `main`.

---

### Task 1: Consent-aware settings and endpoint policy

**Files:**
- Modify: `src/shared/settings.ts`
- Modify: `manifest.json` (`optional_host_permissions` only; version is Task 4)
- Test: `test/settings.test.ts`
- Modify fixture literals: `test/relay.test.ts`

**Interfaces:**
- Produces `PRIVACY_VERSION = 1`, `PRIVACY_POLICY_URL`, `Settings` with required `privacyConsentVersion: number`, `hasPrivacyConsent(settings: Pick<Settings, "privacyConsentVersion">): boolean`, and the stricter `parseBaseUrl(input: string): string | null`.
- `DEFAULT_SETTINGS.privacyConsentVersion` is `0`; `getSettings` reads and normalizes the stored number; `saveSettings` persists a partial patch including consent.

- [ ] **Step 1: Add failing settings and URL tests.**

In `test/settings.test.ts`, update the two full-object expectations to include `privacyConsentVersion: 0`. Import `hasPrivacyConsent`, `PRIVACY_VERSION`, and add:

```ts
expect(hasPrivacyConsent({ privacyConsentVersion: 0 })).toBe(false);
expect(hasPrivacyConsent({ privacyConsentVersion: 1 })).toBe(true);
await saveSettings({ privacyConsentVersion: PRIVACY_VERSION });
expect((await getSettings()).privacyConsentVersion).toBe(1);
```

Add `parseBaseUrl` cases:

```ts
expect(parseBaseUrl("http://openrouter.ai/api/v1")).toBeNull();
expect(parseBaseUrl("http://127.0.0.1:11434/v1")).toBe("http://127.0.0.1:11434/v1");
expect(parseBaseUrl("https://openrouter.ai/api/v1")).toBe("https://openrouter.ai/api/v1");
```

- [ ] **Step 2: Run the focused tests and confirm they fail.**

Run: `npx vitest run test/settings.test.ts --pool=threads`

Expected: failures for the missing fields/functions and the accepted remote `http://` URL.

- [ ] **Step 3: Implement the contract and policy.**

In `src/shared/settings.ts`, add the constants, extend `Settings`, and add `hasPrivacyConsent`. `getSettings` must request `privacyConsentVersion` from `chrome.storage.local` and return `0` for missing/non-finite/negative values. In `parseBaseUrl`, reject `http:` unless `url.hostname` is exactly `localhost` or `127.0.0.1`; keep HTTPS and the existing path/query normalization.

In `manifest.json`, change `optional_host_permissions` to:

```json
["https://*/*", "http://localhost/*", "http://127.0.0.1/*"]
```

Update every `Settings` literal in `test/relay.test.ts` to include `privacyConsentVersion: 1`.

- [ ] **Step 4: Re-run settings tests plus typecheck.**

Run: `npx vitest run test/settings.test.ts test/relay.test.ts --pool=threads` and `npm run typecheck`

Expected: all tests pass and tsc reports no errors.

- [ ] **Step 5: Commit.**

```bash
git add src/shared/settings.ts manifest.json test/settings.test.ts test/relay.test.ts
git commit -m "feat: require privacy consent settings and secure endpoints"
```

---

### Task 2: Gate requests and restrict storage access

**Files:**
- Modify: `src/shared/protocol.ts`
- Modify: `src/background/relay.ts`
- Modify: `src/background/index.ts`
- Modify: `src/content/error-copy.ts`
- Test: `test/relay.test.ts`, `test/error-copy.test.ts`
- Create: `test/background.test.ts`

**Interfaces:**
- `ErrorCode` gains `"no_consent"`.
- `testConnection(): Promise<{ ok: boolean; code?: string }>` is exported from `src/background/index.ts` for testing.
- Relay order is `no_key` first, then `no_consent`; neither path calls `stream`.
- Background startup calls `chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })`.

- [ ] **Step 1: Write failing tests.**

In `test/relay.test.ts`, add a relay whose settings have `apiKey: "k"` and `privacyConsentVersion: 0`; assert the last response is `{ event: "error", code: "no_consent" }` and `stream` was not called. Add a case with empty key and consent 0 that still returns `no_key`.

In `test/error-copy.test.ts`, assert `errorCopy("no_consent")` has action `"去设置"` and explains the privacy acknowledgment.

Create `test/background.test.ts` that stubs `chrome` with `storage.local.setAccessLevel` and `get`, plus runtime/action listener stubs, then dynamically imports `../src/background/index` and asserts:

```ts
expect(setAccessLevel).toHaveBeenCalledWith({ accessLevel: "TRUSTED_CONTEXTS" });
expect(await testConnection()).toEqual({ ok: false, code: "no_consent" });
```

Use stored settings with a key and `privacyConsentVersion: 0` for the second assertion; no fetch should be needed.

- [ ] **Step 2: Run the focused tests and confirm they fail.**

Run: `npx vitest run test/relay.test.ts test/error-copy.test.ts test/background.test.ts --pool=threads`

Expected: missing `no_consent`, missing export, and missing `setAccessLevel` call.

- [ ] **Step 3: Implement the gate and error copy.**

Add `no_consent` to `ErrorCode`. Import and call `hasPrivacyConsent` in `relay.ts` after the `apiKey` check, returning the error before prompt building or streaming. Add the `no_consent` case to `errorCopy`: title mentions privacy consent, detail points to settings, action is `"去设置"`.

In `src/background/index.ts`, import `hasPrivacyConsent`, export `testConnection`, return `{ ok: false, code: "no_consent" }` before the network call when consent is absent, and call `void chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })` at worker startup.

- [ ] **Step 4: Re-run the focused tests and typecheck.**

Run: `npx vitest run test/relay.test.ts test/error-copy.test.ts test/background.test.ts --pool=threads` and `npm run typecheck`

Expected: all pass.

- [ ] **Step 5: Commit.**

```bash
git add src/shared/protocol.ts src/background/relay.ts src/background/index.ts src/content/error-copy.ts test/relay.test.ts test/error-copy.test.ts test/background.test.ts
git commit -m "feat: block network requests without privacy consent"
```

---

### Task 3: Settings-page acknowledgment and accurate copy

**Files:**
- Modify: `src/options/options.html`
- Modify: `src/options/options.ts`
- Modify: `src/options/options.css`
- Modify: `tools/e2e-lib.mjs` (`seedKey` only)
- Modify: `docs/manual-test.md` (add consent checks)
- Test: `test/options.test.ts`

**Interfaces:**
- New checkbox id is `consent`.
- Save flow calls `saveSettings({ apiKey, model, baseUrl, privacyConsentVersion: PRIVACY_VERSION })` only after parsing the URL, checking consent, and obtaining host access.
- `seedKey` writes `apiKey`, `model: "deepseek-flash"`, and `privacyConsentVersion: 1` so existing E2E/screenshot tooling still reaches the API.

- [ ] **Step 1: Write the failing options test.**

Create `test/options.test.ts` that loads `src/options/options.html` into jsdom, stubs `chrome.storage.local.get/set`, `chrome.permissions.request`, and `chrome.runtime.sendMessage`, then dynamically imports `../src/options/options`. Wait for initialization, assert `#consent` is not checked, click `#save`, and assert storage was not written and the status mentions the privacy agreement. In a second test, check `#consent`, click `#save`, and assert storage received `privacyConsentVersion: 1` and the key. Add a third test with stored version 1 asserting the checkbox is checked after initialization.

- [ ] **Step 2: Run the focused test and confirm it fails.**

Run: `npx vitest run test/options.test.ts --pool=threads`

Expected: `#consent` is missing and no consent value is saved.

- [ ] **Step 3: Implement the UI and copy.**

In `options.html`, add the consent block between the model field and actions. Use a real checkbox, default unchecked, with the text:

> 我了解：使用翻译、润色、帮我写或继续追问时，选中的文字、相邻上下文、输入框草稿和备注会发送到我配置的 AI 服务地址（默认 api.deepseek.com）；API Key 只保存在本机，并随请求发送给该地址。

Add a link labeled `隐私政策` to `https://github.com/zyfield/nudge/blob/main/PRIVACY.md` opening in a new tab. Change the API Key hint to say it is stored locally and sent to the service address with requests. Change the footer to mention selected text, nearby context, and that 帮我写 also sends the field draft and note.

In `options.ts`, import `hasPrivacyConsent`, `PRIVACY_VERSION`; set `#consent.checked` from stored settings; gate `saveFromForm` before host permission and saving; show a clear error when unchecked; update `errorText` for `no_consent`; change the invalid-address message to explain HTTPS with local HTTP exception.

Add styling in `options.css` for the consent block (spacing, visible checkbox, link color) without changing unrelated styles.

In `tools/e2e-lib.mjs`, include `privacyConsentVersion: 1` in the `seedKey` `chrome.storage.local.set` object. In `docs/manual-test.md`, add checks for unchecked save, checked save, and a key-without-consent request being blocked.

- [ ] **Step 4: Re-run the focused test and typecheck.**

Run: `npx vitest run test/options.test.ts --pool=threads` and `npm run typecheck`

Expected: all pass.

- [ ] **Step 5: Commit.**

```bash
git add src/options/options.html src/options/options.ts src/options/options.css tools/e2e-lib.mjs docs/manual-test.md test/options.test.ts
git commit -m "feat: require explicit privacy acknowledgment in settings"
```

---

### Task 4: Privacy policy, docs, and version bump

**Files:**
- Create: `PRIVACY.md`
- Modify: `README.md`, `README.zh-CN.md`, `docs/design.md`, `CHANGELOG.md`, `manifest.json`, `package.json`, `package-lock.json`

**Interfaces:**
- Public policy URL is `https://github.com/zyfield/nudge/blob/main/PRIVACY.md`; it must be mentioned in both READMEs and the settings page.
- Version fields become `0.1.2`.

- [ ] **Step 1: Write `PRIVACY.md` in Chinese and English.**

Cover: effective date 2026-12-27; developer contact via GitHub issues; what is stored locally (API key, endpoint, model, consent version); what is read and transmitted only after a user action (selected/edited text, nearby context, title/heading, field draft, note, follow-up); recipient is the endpoint the user configures, default DeepSeek, with no developer backend; provider handling is governed by the provider; no telemetry/ads/sale; retention and deletion (uninstall/clear extension data; provider per its terms); HTTPS rule and loopback exception; consent requirement and how to withdraw by uninstalling/clearing data; Limited Use disclosure; policy changes.

- [ ] **Step 2: Update public documentation and version fields.**

In both READMEs, add the consent checkbox to the install steps and the privacy policy link; make the key-transmission and content-transmission wording match the extension. In `docs/design.md`, update storage fields, permission list, consent gate, HTTPS exception, and the statement about content-script access. Add a `## [0.1.2] - 2026-12-27` section to `CHANGELOG.md` describing consent/privacy, HTTPS restriction, storage restriction, and docs/assets. Update versions in `manifest.json`, `package.json`, and both version fields in `package-lock.json`.

- [ ] **Step 3: Verify version consistency.**

Run: `node -e "const m=require('./manifest.json'),p=require('./package.json'); if(m.version!==p.version) process.exit(1); console.log(m.version)"`

Expected: `0.1.2`.

- [ ] **Step 4: Commit.**

```bash
git add PRIVACY.md README.md README.zh-CN.md docs/design.md CHANGELOG.md manifest.json package.json package-lock.json
git commit -m "docs: add privacy policy and release 0.1.2"
```

---

### Task 5: Edge assets and submission packet

**Files:**
- Create: `docs/store/edge/logo-300.png`, `docs/store/edge/screenshot-translate.png`, `docs/store/edge/screenshot-polish.png`, `docs/store/edge/screenshot-write.png`
- Create: `docs/store/edge/demo.html` (real-extension staging page)
- Create: `tools/store-screenshots.mjs`
- Modify: `tools/make-icons.py` or add a small Pillow renderer for the 300px logo
- Create: `docs/edge-store.md`
- Modify: `package.json` (optional `store:screenshots` script)

**Interfaces:**
- Screenshots are exactly 1280x800 PNG, generated by loading `dist/` in Edge with CDP and using the real extension UI and real API responses.
- `docs/edge-store.md` is the paste-ready source for Partner Center: single purpose, permission justifications, remote code answer, data usage, privacy URL, Chinese listing, search terms, support/website links, and certification notes with a `[在此粘贴审核 Key]` placeholder.

- [ ] **Step 1: Produce the 300x300 logo.**

Reuse the existing icon geometry in `tools/make-icons.py` to render a 300px echo icon into `docs/store/edge/logo-300.png`. Confirm 300x300.

- [ ] **Step 2: Add the staging page and screenshot script.**

Create a clean, realistic page with an article and an editable reply box. The script seeds the key with consent version 1, sets device metrics to width 1280, height 800, deviceScaleFactor 1, and captures:

1. translate: select the article paragraph, click the translate action, wait for stable card text;
2. polish: select text in the editable reply, click the polish action, wait for the rewrite and replacement button;
3. write: place the caret in the editable reply, open 帮我写, fill a Chinese gist, generate, wait for a stable draft.

Use `docs/screenshots/demo.html` or `test/manual.html` helpers where useful, but do not screenshot the README crop size. Assert the PNG dimensions before saving and fail loudly if any action or stable output is missing.

- [ ] **Step 3: Run the screenshot script against real Edge.**

Build first, start headless Edge with `--disable-extensions-except=dist --load-extension=dist --remote-debugging-port=9223` and a fresh `.tmp/store-profile`, then run `node tools/store-screenshots.mjs` (or the npm script). Use `DEEPSEEK_API_KEY` or `key.txt` only on the developer machine. Inspect all three PNGs with the image viewer and verify they show the real toolbar/card without clipping.

- [ ] **Step 4: Write `docs/edge-store.md`.**

Include exact Chinese listing copy (detailed description at least 250 characters), short description from manifest, category, language zh-CN, website/support URLs, logo and screenshot paths, search terms (at most 7 terms / 21 words, each at most 30 chars), privacy page answers, permission reasons for storage/content scripts/DeepSeek host/optional hosts, remote-code answer No, Website content and Authentication information disclosures, limited-use certifications, and certification test steps plus the review-key placeholder. Mention that the review key is created separately in DeepSeek and revoked after review, and that the test page must be top-level (not an iframe).

- [ ] **Step 5: Commit.**

```bash
git add docs/store/edge tools/store-screenshots.mjs tools/make-icons.py docs/edge-store.md package.json
git commit -m "docs: add Edge store assets and submission packet"
```

---

### Task 6: Build, package, and final verification

**Files:**
- Generated: `nudge-0.1.2.zip`
- Verify: `dist/`, `package.json`, `manifest.json`, `PRIVACY.md`, `docs/edge-store.md`

- [ ] **Step 1: Run typecheck, full tests, and build.**

Run: `npm run typecheck`, `npx vitest run --pool=threads`, and `npm run build`.

Expected: no type errors, all test files pass, build logs `[nudge] build ok`. If the sandbox blocks esbuild's helper process, run the exact build command with escalated execution and report the environment limitation rather than editing build config.

- [ ] **Step 2: Create the clean zip.**

Create `nudge-0.1.2.zip` from the contents of `dist/` only, excluding `*.gitkeep`. Verify with a zip listing that `manifest.json` is at the archive root, no `key.txt`/`.tmp`/source files exist, and the manifest version is 0.1.2.

- [ ] **Step 3: Verify store artifacts and policy text.**

Check PNG dimensions (three screenshots 1280x800, logo 300x300), confirm `PRIVACY.md` exists and its URL matches the settings link/docs, confirm no real `sk-` key or review-key placeholder was replaced with a real value in any tracked doc, and confirm `manifest.json` has only the narrowed optional host permissions.

- [ ] **Step 4: Review the final diff and status.**

Run: `git diff --check` and `git status --short`. Report the local commits, the zip path, the screenshot/logo paths, and the remaining user-only steps (push `main`, create the review key, paste it into Partner Center, revoke after review). Do not push or tag.
