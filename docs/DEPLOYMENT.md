# Deployment record — M1

Facts verified against the Vercel API on 2026-12-01. No secrets are stored here
or anywhere in this repo; the app has no backend and needs no environment
variables.

## Live deployment

| Field | Value |
| --- | --- |
| Team | `Alfie` (`alfie-e059`) — `team_M3hwmiboJAH6Pwp7KQx2Gtgl` |
| Project | `voxlab` — `prj_qNmS9xa0CnWm8Bs74I9atRpKxIJP` |
| Production deployment | `dpl_E1s9F98DNJjtxguuBkZctJT75Snk` |
| Production URL | https://voxlab-alfie-e059.vercel.app |
| Deployment URL | https://voxlab-1yn3v41ib-alfie-e059.vercel.app |
| Preview deployment | `dpl_FCr7EQUbFW5fZWYxbysG4vdAVm3M` |
| Preview URL | https://voxlab-ek4vstigg-alfie-e059.vercel.app |
| State | `READY`, `readySubstate: PROMOTED`, alias assigned |
| Region | `iad1` (Washington, D.C.) |
| Node | 26.x |
| Inspector | https://vercel.com/alfie-e059/voxlab/E1s9F98DNJjtxguuBkZctJT75Snk |

## Build settings (saved on the project)

```
framework:        vite            (nominal label only — the build is esbuild)
install command:  npm install --no-save --no-audit --no-fund esbuild@0.28.2 signalsmith-stretch@1.3.2
build command:    node build.mjs
output directory: apps/web/public
```

Verified build log:

```
added 3 packages in 2s
  apps/web/public/app.js      123.0kb
  apps/web/public/app.js.map  213.3kb
⚡ Done in 21ms
Vercel build: public/app.js + 2 worklet(s). Stamp 2026-12-01 23:18Z
Build Completed in /vercel/output [2s]
Deployment completed
```

## ⚠ Deployment Protection is ON

The project has `ssoProtection: { deploymentType: "all_except_custom_domains" }`.
Every `*.vercel.app` URL — preview **and** production — returns:

```
HTTP/2 302
location: https://vercel.com/sso-api?url=...
Protected by Vercel Authentication
```

Promoting to production does **not** bypass this; only a custom domain would.
The Vercel connector exposes no tool to change `ssoProtection`
(`update_project` accepts only name, framework, build/install commands,
output directory and root directory).

**To make the URL publicly openable, turn it off in the dashboard:**

1. Open https://vercel.com/alfie-e059/voxlab/settings/deployment-protection
2. Set **Vercel Authentication** to **Disabled**
3. Save

No redeploy is needed — the setting applies to existing deployments.

Alternatively, keep protection on and open the URL while logged in to Vercel
as a team member.

## Why the upload has no `package.json`

The connector's `create_deployment` takes files as inline strings and
JSON-parses any string that looks like JSON, so `package.json` arrives as an
object and the API rejects it with `files[N].data should be string`.

A UTF-8 BOM defeats that coercion, and npm/esbuild both tolerate it — verified
locally: `npm install`, `npm run build` and all 21 tests pass with BOM'd JSON.
But Vercel's own pre-build detector reads `package.json` with a strict
`JSON.parse` and fails:

```
Could not read /vercel/path1/package.json:
Unexpected token '', "\ufeff{\n  "name"..." is not valid JSON.
```

No encoding satisfies both. So the uploaded set contains **no `package.json`**:
dependencies are installed explicitly and `scripts/vercel-build.mjs` resolves
the engine from TypeScript source through an esbuild alias instead of npm
workspaces. Same sources, same bundle. `presets.json` carries a BOM in the
upload only; the copy in this repo is clean.

Once the repo is connected to Vercel over Git, switch to `npm ci` +
`npm run build` and delete this workaround.

## Verification performed

| Check | Result |
| --- | --- |
| `npm test` | 21/21 pass |
| `npx tsc -p tsconfig.json` | clean |
| `npm run build` | OK |
| `npm run guard:allowlist` | pass (no `<all_urls>`) |
| Playwright smoke (`probe/smoke.mjs`) | 25/25 PASS, no console errors |
| Vercel build | succeeded, output deployed |
| Public URL fetch | 302 → Vercel Authentication (see above) |

Smoke evidence: latency `base 10.0 / output 30.0 / stretch 90.0 / quantum 2.9 /
total 132.9 ms @ 44.1 kHz`; all 8 presets select; slider → `Custom` and reset
restores; WAV `RIFF/WAVE`, PCM 1, mono 16-bit 44.1 kHz, ~1.85 s, peak
30311/32767; player bound to a `blob:` URL.

## Not done

- **No GitHub remote.** No repo URL was supplied and no token is present in the
  environment, so nothing has been committed or pushed. The tree in this
  workspace is the source of truth. CI (`.github/workflows/ci.yml`) is written
  but has never run.
- **Deployment Protection** still on — needs the dashboard toggle above.
