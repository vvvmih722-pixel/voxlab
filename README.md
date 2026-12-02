# VoxLab

Real-time voice processing that runs entirely in the browser. One shared engine,
two thin shells.

- **Pitch and formant shifting**, plus robot, echo and alien effects.
- **No audio ever leaves the device.** No server, no account, no upload, no
  telemetry. Recording produces a local WAV in the browser tab.
- **No driver, no virtual audio cable, no native build, no GPU.**

> **Honest scope:** this changes how your voice *sounds* — pitch, size, timbre,
> effects. It does **not** change your accent. See
> [`docs/ACCENT-FEASIBILITY.md`](docs/ACCENT-FEASIBILITY.md) for why, and what the
> real options are.

---

## Status

| Milestone | Scope | State |
| --- | --- | --- |
| **M0** | Monorepo skeleton, licences, CI, allowlist guard | ✅ done |
| **M1** | Voice engine + web tuning bench | ✅ deployed, awaiting your test feedback |
| **M2** | Chrome extension, strict host allowlist | ⏸ plan written (`docs/M2-PLAN.md`) — needs your sign-off + hostname |
| M3 | Desktop shell / virtual device | ⏸ deferred |
| M4 | Code signing | ⏸ deferred |

Everything currently in scope runs inside Google Chrome. No virtual audio device
and no code signing is required for M0–M2.

**Live:** https://voxlab-alfie-e059.vercel.app — deployment `READY`. Vercel
Authentication is currently enabled on the project, so the URL asks for a
Vercel login until you disable it under Settings → Deployment Protection.
Details and the exact toggle: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

### Documents

| Doc | What it covers |
| --- | --- |
| [`docs/ACCENT-FEASIBILITY.md`](docs/ACCENT-FEASIBILITY.md) | Report A — accent conversion options, latency, GPU, cost, licences, verdict |
| [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md) | Report B — platform ToS, recording consent, AI disclosure |
| [`docs/LATENCY.md`](docs/LATENCY.md) | Bypass + low-latency mode, measured figures, quality trade-offs |
| [`docs/M2-PLAN.md`](docs/M2-PLAN.md) | Extension design: MV3, CSP fallback, allowlist, install, verification |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Deployment record and the Vercel build workaround |

---

## Layout

```
packages/voice-engine/     Shared engine. MediaStream in → MediaStream out.
  presets.json             ← single source of truth for every preset + parameter
  src/index.ts             VoiceEngine class (Web Audio, browser)
  src/graph.ts             node graph and parameter application
  src/presets.ts           loading, clamping, validation (DOM-free)
  src/wav.ts               16-bit PCM WAV encoder (DOM-free)
  worklets/bit-crusher.js  original AudioWorklet processor
  worklets/recorder.js     original AudioWorklet capture tap
apps/web/                  Tuning bench. Static site, deployed to Vercel.
apps/extension/            Reserved for M2. Skeleton + allowlist design only.
scripts/guard-allowlist.mjs  CI guard: rejects <all_urls> and friends
docs/                      Research: accent feasibility, compliance
```

The engine knows nothing about the DOM or any framework. The web app is a thin
shell that wires controls to it; the extension will be another thin shell around
the identical engine. **Neither shell may define its own preset values** — they
all read `packages/voice-engine/presets.json`.

## Signal chain

```
mic ─► input ─┬─► dry ───────────────────────────────────────────┐
              │                                                  │
              └─► pitch/formant ─► ring mod ─► bit crush ─►       │
                  drive ─► wobble ─► low shelf ─► low pass ─┬─► wet ─┤
                                                           │      ▼
                                                           └─► echo ─► sum ─►
              limiter ─► output ─► recorder tap ─┬─► processed MediaStream
                                                 ├─► level meter
                                                 └─► monitor ─► speakers (off)
```

Only one third-party runtime dependency: `signalsmith-stretch` (MIT) for pitch
and formant. Every effect is built from native Web Audio nodes or an original
VoxLab worklet. See [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

---

## Presets

| Preset | What it does |
| --- | --- |
| Clean | True bypass — the A/B reference |
| Natural | Light formant shift + a touch of warmth. **Timbre only, not accent.** |
| Deeper | −4 st pitch, −2 st formant |
| Higher | +5 st pitch, +2.5 st formant |
| Deep + Warm | −5 st pitch, −3.5 st formant, low-shelf warmth |
| Robot | Ring modulation + bit crush + saturation |
| Echo | Neutral voice into a feedback delay |
| Alien | +7 st pitch, +4 st formant, fast wobble, hint of ring mod |

Manual sliders: **pitch**, **formant** and **effect amount** are always visible;
tone, character, space and advanced parameters are behind a disclosure. Moving
any slider switches the badge to *Custom*; "Reset to preset" restores it.

`effect amount` is a dry/wet blend: `0` is your untouched microphone, `1` is fully
processed. Mid values mix both, which sounds like doubling — that is expected.

---

## Using the web bench

1. **Put headphones on.** Monitoring is off by default. Through speakers, the mic
   re-captures the output and you get a feedback howl.
2. **Prefer a wired or USB headset.** Bluetooth adds roughly 100–300 ms and most
   headsets drop to a low-bandwidth hands-free profile once the mic is active.
3. Press **Start microphone** and grant permission.
4. Pick a preset, then fine-tune with the sliders.
5. Enable **Monitor** to hear yourself (headphones only).
6. **Record → Stop → play back → Download WAV.** Space bar toggles recording.

The latency panel reports `baseLatency`, `outputLatency`, the pitch processor's
own lookahead and one worklet quantum. The total is a **floor**, not a promise —
Bluetooth, USB buffering and the OS mixer add more.

If pitch sounds unstable, turn off **echo cancellation** and **noise
suppression**: they run before the engine and can confuse the pitch tracker.

---

## Development

Requires Node 20+. Nothing needs to be installed on an end user's machine.

```bash
npm ci
npm run build       # engine, then web app
npm test            # 21 unit tests (presets + WAV encoder)
npm run typecheck   # tsc --noEmit
npm run guard:allowlist
npm run verify      # guard + build + test
npm run dev         # build, then serve apps/web/public on :5173
```

Build output lands in `apps/web/public/` (`app.js` + `worklets/`), which is the
deploy root. Generated files are git-ignored.

### Deployment

`apps/web` is a static site. No environment variables and no secrets are
required — the app has no backend.

**Preferred path (once this repo is connected to Vercel over Git):**

- Install: `npm ci`
- Build: `npm run build`
- Output directory: `apps/web/public`

**Current path (file-upload deployment, no Git remote yet):**

- Install: `npm install --no-save --no-audit --no-fund esbuild@0.28.2 signalsmith-stretch@1.3.2`
- Build: `node build.mjs` (a copy of `scripts/vercel-build.mjs` placed at the upload root)
- Output directory: `apps/web/public`

Both produce the same bundle from the same sources. The second path exists
because of a tooling limitation, not a design choice:

> The Vercel connector uploads files as inline strings and JSON-parses any
> string that looks like JSON, so a `package.json` arrives as an object and the
> API rejects it. A UTF-8 BOM defeats that coercion and npm/esbuild both accept
> it, but Vercel's own pre-build detector reads `package.json` with a strict
> `JSON.parse` and rejects the BOM. No encoding satisfies both. So the upload
> contains **no `package.json`**: dependencies are installed explicitly and the
> engine is resolved from TypeScript source through an esbuild alias
> (`scripts/vercel-build.mjs`). `presets.json` carries a BOM in the upload only;
> the copy in this repo is clean.

Switch to the Git path as soon as the repository exists and this workaround can
be deleted.

---

## Security and privacy

- All processing is local. There is no network request after the page loads.
- No analytics, no cookies, no storage of audio.
- A recording lives in the tab as a blob URL and disappears when you close it,
  unless you download it.
- No secrets in this repository, ever. CI uses GitHub's per-run `GITHUB_TOKEN`
  with `contents: read` only.
- The extension will use a **configurable host allowlist**, never `<all_urls>`.
  `scripts/guard-allowlist.mjs` fails the build on any catch-all pattern.

## Before using this on real calls

Read [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md). Recording consent, platform
terms and disclosure obligations are your responsibility, and they vary by
jurisdiction. That document is factual research, not legal advice.

## Licence

VoxLab's own source is original. Third-party components and their licences are
listed in [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md). No licence has
been asserted for this repository yet — add a `LICENSE` file to choose one.
