# Contributing

Thanks for looking. This is a small personal-use extension, so the bar for new features is "does it make the
thing you are reading easier to understand or write", not "does it do more". Bug fixes, documentation and
tests are always welcome.

## Getting set up

```bash
npm install
npm run check    # typecheck + unit tests + build, exactly what CI runs
```

Then load `dist/` as an unpacked extension (`edge://extensions` or `chrome://extensions`).

Node 26.13 or newer — the test tooling (vitest 5, jsdom 31) dropped support for older releases, so
`engines` encodes the real floor. There are no runtime dependencies: the extension ships as three bundled
files.

## Before you send a pull request

- `npm run check` passes.
- New behaviour has a unit test under `test/`. UI changes are worth a note in
  [docs/manual-test.md](docs/manual-test.md) so the manual checklist stays honest.
- Manual smoke test: `npm run serve`, open <http://127.0.0.1:8765/manual.html>, and try the flow you touched.
  The fixture page has to be served over http — content scripts do not run on `file://`.
- If you change the shared protocol, prompt text, or the manifest, say so in the PR description; those
  affect every flow at once.

## Conventions

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`,
  `docs:`, `chore:`, `test:`. Keep the subject in the imperative and under about 72 characters.
- User-facing copy is Chinese; identifiers and comments are English.
- Model output is rendered with `textContent`. Do not introduce `innerHTML` for anything that came from the
  model or the page.
- The API key must never be read by a content script, logged, or persisted outside `chrome.storage.local`.
- Keep the bundle dependency-free at runtime. Build tooling may add dev dependencies; the shipped extension
  may not.

## Releases

1. Bump the version in **both** `package.json` and `manifest.json` — `npm run build` fails if they disagree.
2. Add a `CHANGELOG.md` entry.
3. Commit, then tag `vX.Y.Z` and push the tag. The release workflow builds, zips `dist/`, and attaches
   `nudge-X.Y.Z.zip` to the GitHub release.
