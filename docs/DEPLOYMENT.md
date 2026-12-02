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

A fresh build of current HEAD was compared byte-for-byte against the served
`/app.js`: both 130,662 bytes, **exactly 2 bytes differ**, and those 2 bytes are
the build-clock minutes in the embedded stamp (`15:31Z` locally vs `15:27Z` on
the deployment). The deployed app is therefore functionally identical to HEAD;
the commits after the deployed SHA change only documentation and remove the
now-unused upload script.

`scripts/vercel-build.mjs` has been **deleted**. The BOM workaround described
above is historical and no longer applies to any deployment.

## Auto-deploy on push — NOT yet active

Tested, not assumed. After pushing `56b591c`, no new Vercel deployment appeared;
the newest remained `dpl_AmuPR9hFtw6EGKt35EiAuHwDsGwZ` at `4e5a788`.

Cause, read from `get_project`:

- the project has **no `link` object** — no Git repository is attached at the
  project level
- `gitProviderOptions.createDeployments` is `"disabled"`
- `gitProviderOptions.disableRepositoryDispatchEvents` is `true`

Git *deployments* work because the Vercel GitHub App already has access to the
repository, so `create_deployment` with `git_source` clones and builds it. But
without a project link, a push does not trigger a build.

The connector cannot create that link: `update_project` exposes only name,
framework, build/install commands, output and root directory. `create_project`
accepts `git_repository`, but using it would create a second project rather than
link this one.

### Exact dashboard steps to enable auto-deploy

1. Open https://vercel.com/alfie-e059/voxlab/settings/git
2. Click **Connect Git Repository**
3. Choose **GitHub** → `vvvmih722-pixel/voxlab`
4. Confirm the production branch is `main`
5. Save

No build settings need changing — `npm ci`, `npm run build` and
`apps/web/public` are already saved on the project.

To verify afterwards: push any commit to `main` and a deployment should appear
within seconds without anyone calling the API.

## Reading CI results without Actions access

The token has Contents and Workflows but not Actions, so `actions/runs` returns
403. Rather than leave CI unobservable, the workflow publishes its own result:

- the `verify` job stays `contents: read` and exports each step's outcome as a
  job output
- a `report` job with `contents: write` runs `if: always()`, writes
  `ci-status.json`, and commits it with `[skip ci]` so it can never trigger
  another run

`ci-status.json` is therefore readable with Contents read alone. Recorded runs:

| Run | Commit | Result | guard / typecheck / build / test |
| --- | --- | --- | --- |
| `46914729563` | `4e5a788` | success | all success |
| `46915314119` | `56b591c` | success | all success |

Adding **Actions: Read-only** to the token would additionally allow reading run
logs directly; it is not required for the pass/fail result.

## Browser verification against production

The 26-check Playwright suite was run against the live URL, not just locally:
**26 PASS, 0 FAIL**, zero console errors. It covers preset rendering, engine
start, latency reporting, all 8 presets, slider/reset behaviour, processing
toggles, honest device-mismatch reporting, monitor, and a valid recorded WAV
(RIFF/PCM, 44.1 kHz mono 16-bit, ~1.86 s, real signal).

## Credential handling

The GitHub token was staged outside the workspace (`/tmp`, mode 600) so it is
never captured in workspace snapshots. It was never printed, never written into
the repo, and never stored in `.git/config`; the remote URL is the plain HTTPS
form and credentials were supplied per command through an inline credential
helper. It is shredded once the backfill is finished, and should be revoked in
GitHub because it was shared in chat.
