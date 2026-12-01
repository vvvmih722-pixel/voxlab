# Accent softening — feasibility study

Research deliverable A. Written before M0/M1 and does not block them.

**Bottom line: not feasible inside this project's scope, and not attempted.**
Real-time accent conversion is a neural speech task, not a DSP task. Nothing
credible runs as a Chrome extension on a live microphone. The commercial products
that do work are separate desktop installs and a procurement decision.

---

## 1. What DSP can and cannot do

An accent lives in **phoneme realisation, vowel targets, consonant articulation,
stress and rhythm**. None of those are pitch or timbre.

| Technique | Can | Cannot |
| --- | --- | --- |
| Pitch shift | Change perceived highness/lowness | Change which sounds you produce |
| Formant shift | Change perceived vocal-tract size ("bigger", "smaller", "warmer") | Map second-language vowel categories onto native targets |
| EQ, compression, noise suppression | Marginal intelligibility gain | Alter articulation or stress timing |
| Echo, robot, alien | Novelty effects | Anything accent-related |

A formant shift moves **all** vowels uniformly. Accent conversion requires
**per-phoneme** remapping. They are different operations.

This is why the `Natural` preset is described in `presets.json` as a light timbre
change that explicitly does **not** soften an accent. The UI repeats that. A unit
test (`presets.test.mjs`) fails if that wording is removed.

---

## 2. Open-source models

Licences below were read from the actual `LICENSE` file in each repository, not
from GitHub's summary field (which is sometimes `NOASSERTION` or wrong).

| Project | Licence (verified) | Real-time? | GPU | What it actually does |
| --- | --- | --- | --- | --- |
| `RVC-Project/Retrieval-based-Voice-Conversion-WebUI` | MIT (`main/LICENSE`) | Yes, with tuning | Strongly recommended | Timbre/identity conversion, not accent |
| `w-okada/voice-changer` | MIT (`master/LICENSE`) — **Beatrice module explicitly NOT MIT** | Yes | CPU possible (`vcclient_win_std`); DirectML/CUDA better | Heavy Python server + browser client |
| `myshell-ai/OpenVoice` | MIT (`main/LICENSE`; README confirms free commercial use since April 2024) | Not designed for live mic | Yes in practice | Cloning + style control |
| `bshall/kNN-VC` | MIT (`master/LICENSE`, Stellenbosch MediaLab) | Offline-leaning | Yes | Any-to-any voice conversion |
| `resemble-ai/chatterbox` | MIT (`master/LICENSE`) | No (TTS) | Yes | Not live mic conversion |
| `Plachtaa/seed-vc` | **GPL-3.0 → restricted** | Real-time variants | Yes | Excluded by licence policy |
| `rogervaas/Real-Time-Accent-Conversion` | **GPL-2.0 → restricted** | **No** | Yes | The only true *accent* repo found — and abandoned |

### The decisive finding

The one repository that actually performs foreign-accent conversion is GPL-2.0,
and its author states the pipeline "didn't yield high robustness I was expecting
(heavy accents poorly recognised & converted)" and that they are no longer
working on it. Measured throughput: **0.66 s to convert 1 s of audio** on a 2013
dual-core laptop — i.e. slower than real time on CPU.

Research-grade results are better but need a server GPU. A non-autoregressive
accent-conversion paper (arXiv 2405.13162) reports **52 ms** average generation
latency and 96× real-time factor — on an **NVIDIA Tesla T4**, served via ONNX and
Triton, trained on 8×V100. **No public weights or licence are stated.** That is a
datacentre deployment, not a browser one.

### Model weights are licensed separately

Permissive *code* does not imply permissive *weights*. RVC and OpenVoice
checkpoints are distributed on model hubs under their own terms. Any commercial
use must be checked per checkpoint. This is a common and expensive trap.

### Excluded on sight

`gridmonetarystir/ai-accent-converter-studio` advertises 21–38 ms RVC/So-VITS on
an RTX 3060, bundles VB-Cable and ships 34 "accent packs". The claims are
unverified, the licensing and redistribution position is unclear, and bundling
VB-Cable requires paid distributor licences. **Not recommended, not used.**

---

## 3. Commercial products

| Product | Latency | Cost | Deployment | Accent coverage |
| --- | --- | --- | --- | --- |
| **Sanas** | Vendor claims "no perceptible delay"; third parties report ~40 ms and ~200 ms (inconsistent) | Enterprise, custom | Runs on the agent's machine; no telephony change | Many inputs → US/UK English |
| **Krisp Accent Conversion** | ~200 ms reported | From **$8/user/mo** annual (1 hr/day shared) to **$15/user/mo** annual (4 hr/day speaker-side) | On-device desktop app | Launched Indian→US English, 17+ dialects |
| **Tomato.ai** | Low latency; on-device and online options | **$10/mo** individual (annual); enterprise custom | On-device | Explicitly lists **Egyptian**, Indian, Filipino, LatAm, Pakistani |
| **ElevenLabs Voice Changer** | Realtime models ~**570–620 ms** to first audio | **$0.12/min** | Cloud API, WebSocket | ❌ Changes voice identity and **preserves accent** |

Two things worth noting:

1. **ElevenLabs is the wrong tool for this job.** Its voice changer deliberately
   preserves delivery and accent. It is not an accent converter.
2. Latency figures for the on-device products come from vendor marketing and
   secondary write-ups, and they disagree with each other. Treat them as
   indicative and measure in a trial.

---

## 4. Verdict

**Do not build accent conversion into M0–M2.** Reasons, in order of weight:

1. **Nothing credible runs in a Chrome extension** on a live `getUserMedia`
   stream. The permissive open-source models are GPU/Python-server shaped and
   convert identity, not accent.
2. **A cloud API adds 200–600 ms+** round trip plus jitter, on top of existing
   call latency — and it sends **customer call audio to a third party**, which is
   a serious problem for a call centre regardless of quality.
3. **The products that work are separate desktop installs.** That is deferred
   M3 territory and a purchasing decision, not a coding task.
4. **Regulatory exposure is higher.** Neural voice conversion is far more likely
   to fall under EU AI Act Article 50 disclosure duties than plain DSP editing.
   See `COMPLIANCE.md`.

### If accent softening is a genuine business need

**Tomato.ai** is the cheapest credible trial: it explicitly lists Egyptian
accents, is around $10/mo for an individual, and offers an on-device mode.
Evaluate it as a **bought product alongside** VoxLab, not inside it. Krisp is the
alternative if you already pay for its noise cancellation. Sanas is the
enterprise-scale option.

Keep VoxLab's DSP scope honest and separate. Mixing the two would oversell what
this repository can do.

---

## 5. Sources

- Sanas: `sanas.ai/outcomes/reduce-handle-time`, `sacra.com/c/sanas`,
  `nearshoreamericas.com` (also the source of the discrimination criticism).
- Krisp: `toolworthy.ai/tool/krisp-ai-accent-conversion`,
  `financialexpress.com` coverage of the real-time accent converter debate.
- Tomato.ai: `tomato.ai/blog/product/introducing-accent-softening-for-everyone/`.
- ElevenLabs: `elevenlabs.io/pricing/api`, Realtime v1 Mini/Max coverage.
- Academic: `arxiv.org/pdf/2405.13162`.
- Licences: raw `LICENSE` files on each repository's default branch.

Latency and price figures for commercial products are vendor or secondary
claims and were not independently measured. Re-check before purchasing.
