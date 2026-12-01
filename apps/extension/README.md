# @voxlab/extension — reserved for M2

**Status: skeleton only. No manifest, no injected code.** This directory exists so
the monorepo shape is settled; the extension is built in milestone M2, after the
M1 web bench has been tested and signed off.

## What it will be

A thin Manifest V3 wrapper around the same `@voxlab/voice-engine` the web app
uses. It will replace the page's `navigator.mediaDevices.getUserMedia` result with
the engine's processed `MediaStream`, so a browser dialer receives the processed
microphone without any change to the dialer itself.

Planned shape:

| Piece | World | Why |
| --- | --- | --- |
| `main-world.js` | `MAIN` | `getUserMedia` lives in the page's JS world. An isolated content script cannot patch it. |
| `bridge.js` | `ISOLATED` | Only this world has `chrome.*`. Reads the allowlist from `chrome.storage` and relays it. |
| `options.html` | extension page | Where the user edits the host allowlist. |

`MAIN` world scripts have **no** `chrome.*` access, so the allowlist must be
relayed across the bridge rather than read directly.

## Hard rules (enforced, not aspirational)

1. **Never `<all_urls>`.** `scripts/guard-allowlist.mjs` fails CI on any catch-all
   host pattern, including `*://*/*` and `https://*/*`.
2. **Configurable allowlist.** Hosts come from user configuration, not a hardcoded
   list baked into the manifest. See `allowlist.example.json`.
3. **Audio only.** No message reading, no message sending, no scraping, no
   automation, no DOM mutation beyond the audio patch. This keeps the extension
   clear of platform rules against unofficial clients and automation.
4. **User-initiated.** Processing is off until the user turns it on for that host.
5. **No remote code.** Everything ships in the package; the engine and its WASM
   are bundled locally.

## Open input needed before M2

- The exact ViciDial hostname to allow (for example `dialer.example.com`).
- Whether `web.whatsapp.com` is in scope for the first cut.

The current decision is **defer to M2**: build the allowlist mechanism with an
empty default, then populate it once those hostnames are confirmed.
