# M2 plan — Chrome extension (preparation only, not built)

Status: **design only.** No extension code exists beyond this document, the
allowlist example, and the CI guard. Nothing here is implemented yet.

Constraints verified against Chrome's own documentation on 2026-12-01.

---

## 1. Architecture

The engine is already shell-agnostic (`MediaStream` in → `MediaStream` out), so
M2 reuses `packages/voice-engine` unchanged. Three pieces:

| Piece | Role |
| --- | --- |
| **Content script** (`ISOLATED` world) | Detects an allowlisted host, shows the in-page control, requests processing |
| **MAIN-world injector** | Patches `navigator.mediaDevices.getUserMedia` so the page receives the processed stream |
| **Offscreen document** | Owns the `AudioContext`, worklets and WASM |

### Why an offscreen document

Service workers have **no DOM and no Web Audio**. Chrome's offscreen API exists
precisely for this: "Service workers don't have DOM access, and many websites
have content security policies that limit the functionality of content scripts."
[1](https://developer.chrome.com/docs/extensions/reference/api/offscreen)

Available Chrome 109+, MV3+, requires the `"offscreen"` permission. Only
`chrome.runtime` is available inside it — enough to message the service worker.

### Why the MAIN world is required

A content script in the `ISOLATED` world has its own JS context. Patching
`getUserMedia` there does **not** affect the page. The patch must run in
`"world": "MAIN"`, which MV3 supports directly in `content_scripts`.
[2](https://bestchromeextensions.com/docs/guides/manifest-v3-fields/)

### Signal flow

```
page calls getUserMedia({audio:true})
  → MAIN-world patch intercepts
  → asks offscreen doc (via content script + service worker) for processed stream
  → offscreen: real mic → VoiceEngine → MediaStreamDestination
  → processed MediaStream returned to the page
  → page's RTCPeerConnection sends the processed voice
```

The page never learns it was substituted. **No automation, no message injection,
no DOM scraping** — audio only.

---

## 2. CSP / AudioWorklet — the real problem, and the fallback

This is the part most likely to break, so it is specified rather than hoped for.

### The constraint

MV3 `extension_pages` CSP allows **only** `'self'`, `'none'` and
`'wasm-unsafe-eval'` in `script-src`. It **cannot be relaxed** — no
`'unsafe-inline'`, no hashes, no nonces, no remote hosts.
[3](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/content_security_policy)
[4](https://moderok.dev/blog/chrome-extension-refused-to-execute-inline-script-csp/)

Two concrete consequences for us:

1. **`audioWorklet.addModule(blobURL)` is blocked.** A `blob:` URL is not
   `'self'`. This is a documented MV3 failure:
   `Refused to load the script 'blob:chrome-extension://…' … violates … "script-src 'self'"`.
   [5](https://stackoverflow.com/questions/72169823/chrome-extension-mv3-refused-to-load-the-script)
2. **signalsmith-stretch builds its WASM worker from a Blob by default.** That
   is exactly the pattern MV3 refuses.

### Planned solution, in order of preference

**Primary — packaged files, no Blob anywhere.**
Ship `bit-crusher.js` and `recorder.js` as real files and load them by
`chrome.runtime.getURL(...)`, which resolves to a `chrome-extension://` URL and
satisfies `'self'`. Set `createStretch.moduleUrl` to a packaged URL as well — the
engine **already supports this** via `VoiceEngineOptions.stretchModuleUrl`, added
in M1 for exactly this reason. Declare `script-src 'self' 'wasm-unsafe-eval'` so
WASM compiles.

**Fallback A — sandboxed page.** If Signalsmith still insists on a Blob worker,
move the audio graph into a page listed under the `sandbox` manifest key.
Sandboxed pages get their own relaxed CSP and may use `eval`/Blob, at the cost of
losing extension API access (messaging via `postMessage`). Chrome's docs note
sandboxed pages cannot reach extension APIs directly.
[6](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/sandbox)
MDN explicitly warns: **do not relax CSP merely for WebAssembly** — prefer
`'wasm-unsafe-eval'`. So this is a genuine fallback, not the plan.
[6](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/sandbox)

**Fallback B — ScriptProcessorNode.** Deprecated and runs on the main thread,
but it needs no module loading at all. Quality and latency both worse. Last
resort only, and I would tell you before shipping it.

**Explicitly rejected:** a `data:` URI workaround for `addModule`. It works in
some Chrome versions but is not a documented, supported path and would be a
silent breakage risk on update.

I will verify the primary path in a real unpacked extension **before** writing
the rest of M2, and report which route actually worked.

---

## 3. Runtime-editable allowlist — never `<all_urls>`

### Manifest

```jsonc
{
  "host_permissions": [],            // populated at build time from your hosts
  "optional_host_permissions": [],   // runtime grants requested per-host
  "permissions": ["storage", "offscreen", "scripting"]
}
```

`<all_urls>` is **never** emitted. `scripts/guard-allowlist.mjs` already fails CI
if it or any catch-all appears anywhere under `apps/extension`.

### Two-layer design

1. **Manifest layer** — the hosts you approve are compiled into
   `host_permissions` at build time. This is the hard ceiling Chrome enforces.
2. **Runtime layer** — `allowlist.json` in `chrome.storage.local`:

```jsonc
{
  "enabled": false,
  "hosts": []      // e.g. ["dialer.example.com", "web.whatsapp.com"]
}
```

An options page lets you add, remove, enable and disable hosts. Adding a host
that is not in the manifest ceiling triggers
`chrome.permissions.request()` — a real Chrome consent prompt, not a silent
grant. Removing a host takes effect immediately.

**Why both:** runtime config alone cannot exceed the manifest, and manifest
alone cannot be edited without a rebuild. Together you get a safe ceiling plus
day-to-day control.

Ships **empty and disabled**. You decide the scope; I do not populate it.

### WhatsApp warning

Per Report B, enabling `web.whatsapp.com` carries account-suspension risk that
mic-side processing does not clearly avoid. The options page will show that
warning next to the host, and require an explicit acknowledgement before
enabling it.

---

## 4. Install and update from GitHub Releases

### CI produces the artefact

A release workflow (added in M2) will:
1. Run guard → typecheck → build → test.
2. Build the extension with your approved hosts in the manifest.
3. Zip `apps/extension/dist/` as `voxlab-extension-vX.Y.Z.zip`.
4. Attach it to a GitHub Release, with the commit SHA in the release notes.

Contents permission is enough to create Releases — there is no separate
releases permission.

### Install (first time)

1. Download `voxlab-extension-vX.Y.Z.zip` from the Releases page.
2. Unzip to a permanent folder — **not** a temp folder, Chrome reads it live.
3. Open `chrome://extensions`.
4. Enable **Developer mode** (top right).
5. **Load unpacked** → select the unzipped folder.
6. Pin the icon, open options, add your host, enable.

### Update

1. Download the new zip.
2. Unzip **over the same folder**, replacing files.
3. `chrome://extensions` → click the **reload** icon on VoxLab.
4. Refresh any open dialer tab.

### Honest limitations of this route

- **No auto-update.** Unpacked extensions do not self-update. Chrome's
  `update_url` self-hosting works only for CRX on allowed platforms and is
  blocked for normal consumer Chrome on Windows/macOS. Every update is manual.
- **Developer-mode warning.** Chrome shows a "disable developer mode
  extensions" prompt on some launches. Expected, not a fault.
- **The extension ID changes** if you load from a different folder. A fixed
  `key` in the manifest pins it; I will include one.
- **Chrome Web Store is the only real auto-update path.** If manual updates
  become annoying, that is the conversation to have — it needs a privacy
  policy, a listing, and review.

---

## 5. How you confirm the call actually carries the processed voice

Four tests, cheapest first. The first two need no second person.

### Test 1 — local loopback proof (30 seconds, no call)

On the dialer page, open the extension, pick **Deeper**, then use the web app's
Record on the same preset. If the recorded WAV is pitched down, the engine works.
This proves the engine, **not** the routing.

### Test 2 — the definitive routing check (DevTools, no second person)

This is the one that actually answers your question. On the dialer page, open
DevTools → Console and run:

```js
const s = await navigator.mediaDevices.getUserMedia({ audio: true });
const t = s.getAudioTracks()[0];
console.log(t.label, t.getSettings());
```

- If the extension is working, the track is a **`MediaStreamAudioDestinationNode`
  track**, and its label will **not** be your microphone's name.
- If you see your real mic name (e.g. "Microphone (Realtek…)"), the patch is
  **not** applied and the call is carrying your raw voice.

The extension will also expose a badge state and an in-page indicator so you
can see this without DevTools.

### Test 3 — echo test / second device (the real proof)

Call a second phone or a colleague, speak with **Deeper** on, then toggle the
extension off mid-call. The listener should hear the pitch change **live**. If
nothing changes, the audio is not routed.

Most dialers have an echo/loopback test extension — that gives you the same
proof without a second person.

### Test 4 — record the far end

If the dialer records calls, make a short test call with the effect on and play
back the recording. That is the ground truth for what the customer heard.

**I will build Test 2's indicator into the extension UI so the normal check is
one glance, not a console command.**

---

## 6. What I need from you before building

1. **Your ViciDial hostname** — see below for how to find it.
2. **Whether `web.whatsapp.com` is in scope**, given the suspension risk in
   Report B.
3. Confirmation that **manual update via Releases** is acceptable, or whether
   you want to pursue Web Store listing.

## How to find your ViciDial hostname

Open the dialer in Chrome and look at the address bar. The hostname is the part
between `https://` and the next `/`:

```
https://dialer.yourcompany.com/agc/vicidial.php
        └──────── hostname ───────┘
```

- Send **only the host**, e.g. `dialer.yourcompany.com` — no `https://`, no path.
- If it runs on a non-standard port, send that too, e.g. `dialer.example.com:8443`.
- If it is an IP address, send the IP.
- If you are unsure, open DevTools → Console and run `location.host` — that
  prints exactly the string I need.
- If the dialer embeds the phone in an iframe on a **different** host, I need
  that host as well. Run `location.host` inside the frame, or send me the URL
  you see when you right-click the phone area → "This Frame" → "View Frame Source".

---

## Sources

1. https://developer.chrome.com/docs/extensions/reference/api/offscreen
2. https://bestchromeextensions.com/docs/guides/manifest-v3-fields/
3. https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/content_security_policy
4. https://moderok.dev/blog/chrome-extension-refused-to-execute-inline-script-csp/
5. https://stackoverflow.com/questions/72169823/chrome-extension-mv3-refused-to-load-the-script
6. https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/sandbox
