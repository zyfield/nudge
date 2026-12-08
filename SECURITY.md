# Security policy

Nudge holds an API key and reads the text you select, so security reports are welcome and taken
seriously.

## Reporting a vulnerability

Please **do not** open a public issue for anything that could expose an API key or page content, or that
would let a page drive the content script in ways it should not.

Report it privately through
[GitHub security advisories](https://github.com/zyfield/nudge/security/advisories/new). If that is not
available to you, open an issue that only says you have a security report and how to reach you — without
details — and a maintainer will follow up.

Expect an initial reply within about a week. This is a side project, so please be patient; a fix landed and
released is the goal, not a bounty.

## What is in scope

- Leaking the stored API key to page scripts, logs, telemetry, or a third party.
- Sending page content anywhere other than the endpoint configured in settings (DeepSeek by default).
- Requesting broader host access than the single origin the user saved.
- A page being able to read the card's contents, forge requests, or control the toolbar without the user
  acting.
- Injection: model output is rendered with `textContent`, never `innerHTML`; report any path that turns
  model or page text into markup, script, or an event handler.
- Writing back into the wrong element, across the wrong selection, or into a password field.

## What is out of scope

- The configured API provider itself and its pricing, rate limits, or model behaviour — report those to
  that provider. Pointing Nudge at a provider sends page content there; that is the user's choice.
- Prompt injection that only makes the model say something silly, with no effect beyond the card.
- The extension needing broad `http`/`https` host permissions in order to offer a selection toolbar
  anywhere; that is a deliberate design choice, documented in the README.
- Anything requiring an already-compromised browser profile or an attacker who can already run code locally.

## Supported versions

This project is pre-1.0. Only the latest release on `main` receives fixes.
