# Deployment record

Facts verified against the Vercel and GitHub APIs. No secrets are stored here or
anywhere in this repo; the app has no backend and needs no environment
variables.

## Live deployment

| Field | Value |
| --- | --- |
| Team | `Alfie` (`alfie-e059`) — `team_M3hwmiboJAH6Pwp7KQx2Gtgl` |
| Project | `voxlab` — `prj_qNmS9xa0CnWm8Bs74I9atRpKxIJP` |
| Source | GitHub `vvvmih722-pixel/voxlab`, branch `main` (repo id `1480011147`) |
| Production deployment | `dpl_AmuPR9hFtw6EGKt35EiAuHwDsGwZ` |
| Production URL | https://voxlab-alfie-e059.vercel.app |
| State | `READY`, `readySubstate: PROMOTED`, aliases assigned |
| Region | `iad1` (Washington, D.C.) |
| Node | 26.x |
| Inspector | https://vercel.com/alfie-e059/voxlab/AmuPR9hFtw6EGKt35EiAuHwDsGwZ |

## Build settings (saved on the project)

```
framework:        vite            (nominal label only — the build is esbuild)
install command:  npm ci
build command:    npm run build
output directory: apps/web/public
```

These are the same commands CI runs. Verified build log:

```
Cloning github.com/vvvmih722-pixel/voxlab (Branch: main, Commit: 4e5a788)
added 6 packages, and audited 9 packages in 1s
found 0 vulnerabilities
Engine built: dist/index.js, dist/core.js
Web built: public/app.js + 2 worklet(s).
Build Completed in /vercel/output [3s]
```

## Deployment Protection — disabled

The production URL returns **200** anonymously. Vercel Authentication was turned
off in the dashboard; `ssoProtection` is `null` on the project. The connector's
`update_project` does not accept `ssoProtection`, so this remains a
dashboard-only setting.

## Historical: why the old upload had no `package.json`

> Superseded. This applies only to the deleted file-upload path, kept for
> context. Git deployments use `npm ci` and a normal `package.json`.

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

## GitHub backfill — PUSHED

Repo: `https://github.com/vvvmih722-pixel/voxlab` (private)

All **20 commits** are on `main`. Verified after push:

| Check | Result |
| --- | --- |
| Remote HEAD vs local HEAD | `f8b862e` — identical |
| Commits on remote | 20 |
| Files on remote | 38 |
| Forbidden paths (deps, dist, bundles, maps, env, wav) | none |
| `.github/workflows/ci.yml` | present |
| `docs/` | all 5 documents present |
| ahead/behind | 0 / 0 |

### Token permissions actually confirmed

Verified by read-only calls before any write, then by the push itself:

| Permission | Confirmed |
| --- | --- |
| Metadata read | yes — `GET /repos/...` 200 |
| Contents read | yes — `GET /branches` 200 |
| Contents write | yes — push accepted |
| Workflows write | yes — `ci.yml` accepted on push |
| **Actions read** | **no — 403** |

Because Actions read is absent, CI results cannot be read programmatically.
Also tried and blocked: `commits/main/status` (`statuses=read`, 403),
`commits/main/check-runs` (`checks=read`, 403 — fine-grained tokens do not
support the Checks API at all), and the workflow badge (404 on a private repo).

To let CI results be read, add **Actions: Read-only** to the token at
`https://github.com/settings/personal-access-tokens`. Editing permissions keeps
the same token value.

### Credential handling

The token was staged outside the workspace (`/tmp`, mode 600) so it is not
captured in workspace snapshots. It was never printed, never written into the
repo, and never stored in `.git/config` — the remote URL is the plain HTTPS
form and credentials were supplied per-command via an inline credential
helper. Shredded after the backfill completed.

### Token permissions required — four, not three

| Permission | Level | Why |
| --- | --- | --- |
| Contents | Read & write | Push commits; create tags and Releases |
| Workflows | Read & write | Pushing `.github/workflows/ci.yml` is refused without it |
| **Actions** | **Read-only** | Read workflow runs and logs to report CI results |
| Metadata | Read-only | Mandatory, auto-added |

Verified against GitHub docs: `rest/repos/contents` (Contents write + Workflows
write for `.github/workflows`), `rest/actions/workflow-runs` (Actions read to
list runs). Scope to this one repo, 30-day expiry, delivered via the secrets
panel — never pasted into chat.

### Local state

- **19 commits**, small and clearly messaged, on branch **`main`**.
- 38 tracked files, ~232 KB. Working tree clean.
- Excluded and verified: `node_modules`, `dist/`, `apps/web/public/app.js`,
  sourcemaps, generated `apps/web/public/worklets/`, `.env*`, `*.wav`.
- Secret scan across all tracked files **and the full commit history**: zero
  token-shaped strings.
- Backup bundle at `/home/user/voxlab-backfill.bundle` — `git bundle verify`
  reports a complete history.

### Branch fix

The local branch was initially `master`, but `ci.yml` triggers on `main`.
Pushing `master` would have meant **CI never ran**. Renamed to `main` before
any push.

### CI dry run — passed

Cloned the repo fresh into a separate directory and ran every CI step exactly
as the runner would:

```
git clone → 38 files, branch main
npm ci    → added 6 packages, 0 vulnerabilities
guard     → Allowlist guard passed
typecheck → clean
build     → Engine built + Web built (app.js + 2 worklets)
test      → 26/26 pass
artifact  → apps/web/public/ contains app.js, index.html, styles.css, worklets/
```

This proves nothing required is gitignored and the lockfile is consistent.

## Vercel — deployed from Git

The connector's `update_project` has no Git field, so a repo cannot be attached
to an existing project through it. But `create_deployment` accepts `git_source`,
and the Vercel GitHub App already had access to the repo — so a Git deployment
worked directly, with no dashboard step.

Settings applied via `update_project`:

```
framework: vite
install:   npm ci
build:     npm run build
output:    apps/web/public
```

Deployment `dpl_AmuPR9hFtw6EGKt35EiAuHwDsGwZ`, from `main` at `4e5a788`:

| Check | Result |
| --- | --- |
| Clone | `github.com/vvvmih722-pixel/voxlab` (main, 4e5a788) |
| Install | `npm ci` — added 6 packages, 0 vulnerabilities |
| Build | `npm run build` — engine + web, 2 worklets |
| State | **READY**, substate **PROMOTED** |
| Aliases assigned | yes |
| Time to ready | 6.6 s |

Live verification of https://voxlab-alfie-e059.vercel.app:

| Path | Status | Size |
| --- | --- | --- |
| `/` | 200 | 10,022 B |
| `/app.js` | 200 | **130,662 B** — identical to the local build |
| `/worklets/recorder.js` | 200 | 3,109 B |
| `/worklets/bit-crusher.js` | 200 | 2,359 B |

The served bundle contains `measureLoopback`, `setLatencyMode`,
`stretchBypass` and `MessageChannel`; the served HTML contains `latencyMode`,
`loopbackResult` and `stretchState`. The step-3 latency work is live.

`scripts/vercel-build.mjs` has been **deleted**. The BOM workaround described
above is historical and no longer applies to any deployment.

## Remaining

- **Auto-deploy on push** is verified separately below; the project's
  `gitProviderOptions.createDeployments` was `disabled` when first read, so
  push-triggered builds needed confirming rather than assuming.
- **Actions read** is still absent from the token. CI results are read from
  `ci-status.json`, which the workflow commits with Contents write. Adding
  Actions: Read-only would allow reading run logs directly.
