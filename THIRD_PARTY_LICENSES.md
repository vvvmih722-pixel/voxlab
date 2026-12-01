# Third-party licences

Every third-party component used by VoxLab, with its licence verified by reading
the actual licence file or package metadata — not from memory.

**Policy:** only MIT, Apache-2.0 or BSD is permitted. GPL, AGPL, LGPL and MPL are
treated as restricted and excluded. Unlicensed code is excluded. No code, assets,
fonts, images or audio have been copied from any other repository or from any
commercial application; all VoxLab source is original.

---

## 1. Runtime dependencies (shipped to the browser)

The runtime dependency tree is exactly **one** package.

### signalsmith-stretch 1.3.2 — MIT

- Author: Geraint Luff / Signalsmith Audio Ltd.
- Purpose: real-time pitch shifting, formant shifting and formant compensation
  (JS + WebAssembly, loaded as an AudioWorklet).
- Source: <https://github.com/Signalsmith-Audio/signalsmith-stretch>
- Package: <https://www.npmjs.com/package/signalsmith-stretch>
- Verified: `package.json` declares `"license": "MIT"`; the upstream repository
  contains `LICENSE.txt` (branch `main`) reproduced below.
- **Note:** the published npm tarball contains only `README.md`,
  `SignalsmithStretch.js`, `SignalsmithStretch.mjs` and `package.json` — it does
  **not** ship the licence file. The upstream text is therefore reproduced here
  in full to satisfy the attribution requirement.
- The WebAssembly payload is embedded in the JS as base64; there is no separate
  `.wasm` download and no network request at runtime.

```
MIT License

Copyright (c) 2022 Geraint Luff / Signalsmith Audio Ltd.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. Build-time only (never shipped)

These run in CI and on a build machine. Their code is not included in any
distributed artifact.

### esbuild 0.28.2 — MIT

- Author: Evan Wallace
- Purpose: bundling the engine and the web shell.
- Verified: `node_modules/esbuild/LICENSE.md`, plus `"license": "MIT"` in
  `package.json`.

```
MIT License

Copyright (c) 2020 Evan Wallace

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

esbuild's platform-specific optional packages (`@esbuild/linux-x64` and
siblings) carry the same MIT licence.

### TypeScript 5.9.3 — Apache-2.0

- Author: Microsoft Corporation
- Purpose: type checking only (`tsc --noEmit`). No TypeScript code is emitted
  into the build; esbuild performs the transpilation.
- Verified: `node_modules/typescript/LICENSE.txt` (Apache License 2.0) and
  `"license": "Apache-2.0"` in `package.json`.
- Full text: <https://www.apache.org/licenses/LICENSE-2.0>
- Apache-2.0 §4 attribution is not triggered by distribution here, because no
  TypeScript source or compiled output ships in the artifact.

---

## 3. Assets

**None.** No third-party images, fonts, icons, audio samples or CSS frameworks
are used.

- The favicon and header mark are original inline SVG written for this project.
- Typography uses the operating system's UI font stack — no web font is loaded.
- All styling is original CSS in `apps/web/public/styles.css`.
- There are no bundled audio files. Test audio is the user's own live microphone.

---

## 4. Evaluated and deliberately NOT used

Recorded so the reasoning is auditable and nobody re-adds them by accident.

| Project | Licence found | Why excluded |
| --- | --- | --- |
| Tone.js | MIT | Capable, but every effect needed here is achievable with native Web Audio nodes. Adding it would enlarge the shipped bundle and the licence surface for no benefit. |
| `cutterbl/SoundTouchJS` | MPL-2.0 | Outside the permitted licence list. |
| `Plachtaa/seed-vc` | GPL-3.0 | Restricted licence; also a GPU/Python server, not a browser component. |
| `rogervaas/Real-Time-Accent-Conversion` | GPL-2.0 | Restricted licence, abandoned upstream, and not real-time on CPU. |
| werman noise-suppression, OBS virtual mic, SynchronousAudioRouter | GPL-2.0 / GPL-3.0 | Restricted licences. |
| `jitsi/rnnoise-wasm` (Apache-2.0), `xiph/rnnoise` (BSD-3) | Permissive | Both acceptable, but not needed: the browser's own `noiseSuppression` is already exposed as a toggle. Revisit only if it proves inadequate. |
| `Theodeus/tuna`, `shichaog/WebRTC-audio-processing`, `tonarino/webrtc-audio-processing` | No licence file found | Excluded: no licence means no permission to reuse. |
| `w-okada/voice-changer` | Root `LICENSE` MIT, GitHub metadata `NOASSERTION` | The Beatrice module is explicitly **not** MIT. Not used. |
| VB-Audio Virtual Cable | Proprietary donationware | Professional use requires a paid licence and §3.4 distributor licences for bundling. Out of scope — nothing here needs a virtual audio device. |
| Clownfish / "Mind Games" and any other commercial voice changer | Proprietary | No code, assets, names or branding referenced. Never decompiled, extracted or inspected. |
| `9heart1111/fake-mic-extension` | MIT | Read as an architectural reference for MV3 world separation only. **No code copied.** Our extension will use a strict host allowlist rather than its broad host permissions. |

---

## 5. Adding a dependency

1. Read the actual `LICENSE` file in the repository **and** the `license` field
   in the published package. They sometimes disagree.
2. Confirm it is MIT, Apache-2.0 or BSD. Anything else needs an explicit
   decision recorded here first.
3. Check whether model weights, fonts, audio or images carry a separate licence
   from the code.
4. Add the component to this file with its version, purpose, verification route
   and full licence text where the upstream package does not ship one.
