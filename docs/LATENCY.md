# Latency work — what changed, what it measures, what it costs

All figures below were **measured in headless Chromium with a fake audio
device** on the build server, at **44.1 kHz**. Your machine reported **48 kHz**
and different buffer sizes. Read the "what I can and cannot claim" section
before treating any number here as yours.

## Your baseline (your PC, real hardware, from your feedback)

| Component | Your reading |
| --- | --- |
| baseLatency | 10.0 ms |
| outputLatency | 43.0 ms |
| Pitch/formant lookahead | 90.0 ms |
| Worklet quantum | 2.7 ms |
| **Estimated round trip** | **145.7 ms** |
| Sample rate | 48 kHz |

The stretch stage was **90 / 145.7 ≈ 62%** of your total. That is the right
thing to attack.

---

## Change 1 — automatic bypass

When a parameter set has **neither pitch nor formant shift**, the stretch stage
is sonically transparent but still costs its full lookahead. The engine now
routes around it and stops the WASM processor (`active: false`), so it also
stops burning CPU.

Implemented as a real parallel path in `graph.ts` (`stretchWet` /
`stretchBypass` gains, 8 ms crossfade to avoid a click), not a gain trick.

**Which presets bypass** — pinned by unit tests in `test/latency.test.mjs`:

| Preset | Pitch | Formant | Bypasses? |
| --- | --- | --- | --- |
| Clean | 0 | 0 | **Yes** |
| Echo | 0 | 0 | **Yes** |
| Natural | 0 | −1 | No — formant alone needs it |
| Deeper | −4 | −2 | No |
| Higher | +5 | +2.5 | No |
| Deep + Warm | −5 | −3.5 | No |
| Robot | −2 | 0 | No — ships with pitch −2 |
| Alien | +7 | +4 | No |

**Robot qualifies if you drag its pitch slider to 0.** Then ring mod, bit crush
and drive all still work — they sit *after* the stretch stage. That is the
"Robot with no shift" case you asked for, and there is a test for it.

### Measured effect (build server, 44.1 kHz)

| Preset | Before | After | Saving |
| --- | --- | --- | --- |
| Clean | 132.9 ms | **42.9 ms** | **−90.0 ms** |
| Echo | 132.9 ms | **42.9 ms** | **−90.0 ms** |

**Cost in sound quality: none.** With no shift the stage was already
transparent. Character effects are unaffected.

---

## Change 2 — low-latency mode

A segmented switch in the latency card: **Quality (90 ms block)** vs
**Low latency (40 ms block)**. Signalsmith's lookahead scales with block length.

### Measured effect (build server, 44.1 kHz, Deeper preset)

| Mode | Stretch | Estimated total |
| --- | --- | --- |
| Quality | 90.0 ms | 132.9 ms |
| **Low latency** | **40.0 ms** | **82.9 ms** |
| | | **−50.0 ms (−38%)** |

### Cost in sound quality — real, and you should listen for it

- **Formant stability drops on sustained vowels.** Shorter analysis window means
  the spectral envelope estimate is noisier; long "aaaah" may warble.
- **Low fundamentals track less reliably.** Below ~30 ms the window holds too
  few cycles of a 100 Hz voice. That is why the floor is 40 ms, not 20 ms, and a
  test asserts it never goes below 30 ms.
- **Transients smear slightly more.** Plosives and sibilants lose a little
  crispness.
- Large shifts (Alien: +7 st) degrade more than small ones (Natural: −1 formant).

I could not evaluate this perceptually — a fake mic produces a synthetic tone,
not speech. **You need to A/B it on your own voice.** That is the one judgement
I cannot make for you.

### A dead end worth recording

I tried `splitComputation: true`, expecting a win. **Measured: it made latency
worse** — 90 ms → **112.5 ms** at the same block size. It spreads CPU work across
quanta but lengthens lookahead. It is **not enabled**, and there is a code
comment saying why so nobody re-adds it.

---

## Change 3 — measured round trip (click test)

The old readout only **summed** reported figures. There is now a **Run click
test** button that measures real elapsed time.

How it works: inject a ~60 ms gated two-partial tone burst into the graph input,
poll the analyser for its arrival, time it with `performance.now()`. Six clicks,
report median, range and jitter.

Three details that were necessary to make it honest:

1. **The live mic is detached during the test.** Otherwise room noise crosses
   the threshold and produces false early detections.
2. **Polling uses `MessageChannel`, not `requestAnimationFrame`.** rAF is capped
   at display refresh (~16.7 ms), which put a hard ~15 ms floor on every reading.
   The message loop brings resolution down to roughly the render quantum.
3. **A 64-sample impulse does not work.** The pitch tracker needs sustained
   periodic signal to lock onto; a click was swallowed entirely and the test
   reported zero detections. A 60 ms tone burst is detected reliably.

### Measured (build server, 44.1 kHz, 6/6 clicks detected in every mode)

| Configuration | Median | Range | Jitter |
| --- | --- | --- | --- |
| Quality, Deeper | **107.8 ms** | 99.1 – 109.4 ms | ±4.1 ms |
| Low latency, Deeper | **54.1 ms** | 49.3 – 59.3 ms | ±4.6 ms |
| Bypassed, Echo | **18.6 ms** | 9.5 – 19.6 ms | ±3.8 ms |

The measured figures are **lower than the summed estimates** (107.8 vs 132.9;
54.1 vs 82.9). That is expected: `outputLatency` describes the path to the
**physical output device**, and the click test taps the graph *before* that.
The difference is roughly the output buffer.

**This is not a bug, and it is why both numbers are shown.** The estimate is the
floor for what a listener hears; the measurement is the engine's own cost.

---

## What I can and cannot claim about your hardware

### Can claim

- The bypass removes the stretch stage's contribution **entirely** — that is
  structural, not device-dependent. On your PC, Clean and Echo should drop from
  145.7 ms to roughly **55.7 ms** (145.7 − 90).
- Low-latency mode cuts the stretch block from 90 ms to 40 ms. On your PC expect
  roughly **145.7 − 50 ≈ 95.7 ms**.
- Both figures above are **arithmetic on your own reported numbers**, which is
  sound because your `baseLatency`, `outputLatency` and quantum stay unchanged.
- The click test now measures rather than sums, and will give you a real figure
  on your machine.

### Cannot claim

- **Any absolute millisecond value as yours.** My 44.1 kHz fake device reported
  base 10.0 / output 30.0 / quantum 2.9. Yours reported base 10.0 / output 43.0 /
  quantum 2.7 at 48 kHz. Different hardware, different buffers.
- **Anything about perceived audio quality.** A fake mic emits a synthetic tone.
  I have no speech signal, so I cannot hear formant warble, tracking failure or
  transient smear. The quality costs listed above are **expected from the
  algorithm's structure**, not observed.
- **Anything about your real acoustic round trip.** The click test injects
  digitally and taps digitally. It excludes your microphone, speakers, room and
  OS mixer. A true acoustic measurement needs a physical loopback cable.
- **Bluetooth behaviour.** A headset adds 100–300 ms that no in-app figure
  captures.

**Next step for you:** run the click test on your PC in all three
configurations and send me the medians. Then we will have measured numbers for
your hardware instead of my estimates.

---

## Verification

- `npm test` — **26/26 pass** (5 new latency tests)
- `npx tsc -p tsconfig.json` — clean
- `npm run build` — OK
- `npm run guard:allowlist` — pass
- Playwright smoke — **26/26 PASS**, no console errors
- Playwright latency probe — all 9 scenarios + 3 click tests, no console errors
