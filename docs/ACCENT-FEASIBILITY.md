# Report A — Real-time accent softening: feasibility

Research only. Verified against primary sources on 2026-12-01. Vendor latency
figures are **vendor claims**, not independent measurements, unless stated.

## Headline

**No permissively-licensed, production-ready, real-time accent conversion model
exists that you can self-host in a browser.** Commercial systems exist and work,
but they are closed, enterprise-priced, and run either on the agent's PC or in
the vendor's cloud. Every open-source route is either too slow, copyleft, or has
non-commercial weights.

**Material change since the last report:** Tomato.ai was **acquired by Sanas on
15 April 2026**. It is no longer an independent low-cost option.
[1](https://www.prnewswire.com/news-releases/sanas-acquires-tomatoai-to-push-real-time-speech-ai-deeper-into-carrier-and-communications-platforms-302742801.html)

---

## 1. What DSP alone can and cannot do

This is the boundary that matters for VoxLab, so it comes first.

| DSP (pitch / formant / EQ) **can** | DSP **cannot** |
| --- | --- |
| Change perceived pitch (fundamental frequency) | Change which phoneme you produce |
| Change perceived vocal-tract size / timbre | Retarget a vowel (e.g. /æ/ → /ɑ/) |
| Add warmth, brightness, grit, echo, metallic tones | Move word stress or sentence rhythm |
| Make a voice sound larger, smaller, higher, lower | Change consonant articulation or linking |

Accent lives in **phoneme choice, vowel targets, stress, rhythm and
intonation patterns**. Pitch and formant shifting operate on the spectral
envelope and fundamental — they do not touch linguistic content. A formant shift
makes the *same* pronunciation sound like it came from a different-sized throat.

**Consequence:** the `Natural` preset is honestly labelled in-app as a light
timbre change, **not** accent softening. That label is correct and must stay.

---

## 2. Commercial systems

| System | Latency (claimed) | Compute | Cost | Licence | Live-call viable? |
| --- | --- | --- | --- | --- | --- |
| **Sanas** | **< 200 ms** [2](https://appconnect.talkdesk.com/apps/sanas-real-time-speech-understanding-platform) | On agent PC; local deployment | **$60/seat/mo** listed on Talkdesk AppConnect [2](https://appconnect.talkdesk.com/apps/sanas-real-time-speech-understanding-platform); enterprise negotiated | Proprietary | **Yes** — purpose-built for contact centres |
| **Tomato.ai** (now Sanas) | **~220 ms** medium accent, **~500 ms** heavy accent [3](https://tomato.ai/blog/tag/compare-accent-vendors/feed/) | **Cloud GPU** near agent | Previously ~$10/mo individual; now enterprise via Sanas | Proprietary | **Yes**, but heavy accents cost ~0.5 s |
| **Krisp** | **~200 ms** [4](https://theoutpost.ai/news-story/krisp-launches-ai-powered-accent-conversion-tool-for-global-communication-13692/) | **On-device, CPU-only** | Core **$8/user/mo**, Advanced **$15/user/mo** (annual); $16/$30 monthly [5](https://www.top10.com/aitools/reviews/krisp) | Proprietary | **Yes** — virtual mic, works with any conferencing app |

Notes that affect a decision:

- **Sanas** covers Indian, Filipino, Latin American, African and **Middle
  Eastern** accents into US/UK output.
  [6](https://landing.cicigroup.co.uk/cici-communications-ltd-blog/how-sanas-is-revolutionizing-global-customer-experience)
- **Tomato.ai explicitly listed Egyptian** among supported accents — relevant to
  you. That coverage now sits inside Sanas.
  [7](https://alignify.co/tools/accent-conversion)
- **Krisp** accent conversion is quota-limited: Core 1 hr/day, Advanced 4 hr/day
  speaker-side. Speaker-side accents listed as Indian, Filipino, South African,
  Latin American. **Egyptian is not named.**
  [5](https://www.top10.com/aitools/reviews/krisp)
- Krisp's on-device model **downgrades to a smaller model on weak PCs**, costing
  quality; Tomato.ai's cloud model avoided that but added network dependence.
  [3](https://tomato.ai/blog/tag/compare-accent-vendors/feed/)
- The ~220 ms vs ~500 ms split is the honest headline: **accent strength drives
  latency**, and heavy accents are where you'd most want the tool.

All three need a **virtual audio device** (system-level mic substitution). None
is a browser API. That is architecturally outside M0–M2 scope.

---

## 3. Open-source models

| Project | Real-time? | Latency | GPU | Licence | Verdict |
| --- | --- | --- | --- | --- | --- |
| **seed-vc** (Plachtaa) | Yes, streaming | **~430 ms** total (≈380 ms algorithm + ~100 ms device); 150 ms inference/chunk [8](https://github.com/Plachtaa/seed-vc) | **Required** for sub-block inference | **GPL-3.0** — verified from `LICENSE` | **Restricted.** Copyleft + too slow for a dialer |
| **kNN-VC** (bshall) | No, offline | n/a | Yes | **MIT** — verified | Licence fine, not streaming |
| **RVC** | Near-real-time VC | ~100–300 ms typical | Yes | **MIT** — verified | Voice conversion, **not accent conversion** |
| **OpenAccent** | **No** | Explicitly states real-time **< 150 ms "does not exist here or anywhere public"** [9](https://github.com/Mr-CoderA/openaccent) | Yes (MPS/CUDA) | Repo **MIT**, but **F5-TTS weights CC-BY-NC 4.0** | **Not commercially usable**; author's own README rules out live use |

The OpenAccent README is the most useful single source here, because it is a
builder stating the limitation against their own interest:

> ❌ Real-time (<150 ms) accent conversion does not exist here or anywhere
> public — phonetic lookahead + two generative stages make it architecturally
> impossible today

Its licence matrix confirms the trap: MIT code, **non-commercial weights**.
[9](https://github.com/Mr-CoderA/openaccent)

seed-vc v2 does add accent conversion, but the streaming tiny model is the
*voice* conversion path; the accent-capable v2 model is 157M params and not the
real-time configuration. [8](https://github.com/Plachtaa/seed-vc)

### Why the latency floor exists

Accent conversion needs to know **which phoneme you meant** before it can
re-render it. That requires lookahead over at least a syllable, then a
generative stage, then a vocoder. Seed-VC's own breakdown: VAD 10–20 ms +
semantic extraction 50–100 ms + CFM inference 100–200 ms + vocoder 20–40 ms.
[10](https://deepwiki.com/plachtaa/seed-vc/5-real-time-voice-conversion)

Pitch shifting needs no such understanding — which is exactly why VoxLab's
stretch stage can run at 40 ms and an accent model cannot.

---

## 4. Honest verdict

1. **For live call-centre use, buy — don't build.** Sanas (which now includes
   Tomato.ai) is the only route with named Egyptian-accent support and
   contact-centre integration. Expect enterprise pricing and a sales cycle, not
   the old $10/mo self-serve.
2. **Krisp at $15/user/mo is the cheapest credible trial**, but verify Egyptian
   coverage before committing — it is not on their published speaker-side list.
3. **Self-hosting is not viable today.** GPL-3.0 plus ~430 ms plus a mandatory
   GPU rules out seed-vc for a browser dialer. The MIT options don't do
   streaming accent conversion at all.
4. **VoxLab should not claim accent softening.** It changes timbre. That is a
   real, useful product — just a different one. Keep the honest label.
5. **A budget of ~200 ms is the realistic target** for any accent product, and
   ~500 ms for heavy accents. Your current 145.7 ms total is *already* below
   what commercial accent conversion costs, because it is doing a fundamentally
   cheaper task.

---

## Sources

1. https://www.prnewswire.com/news-releases/sanas-acquires-tomatoai-to-push-real-time-speech-ai-deeper-into-carrier-and-communications-platforms-302742801.html
2. https://appconnect.talkdesk.com/apps/sanas-real-time-speech-understanding-platform
3. https://tomato.ai/blog/tag/compare-accent-vendors/feed/
4. https://theoutpost.ai/news-story/krisp-launches-ai-powered-accent-conversion-tool-for-global-communication-13692/
5. https://www.top10.com/aitools/reviews/krisp
6. https://landing.cicigroup.co.uk/cici-communications-ltd-blog/how-sanas-is-revolutionizing-global-customer-experience
7. https://alignify.co/tools/accent-conversion
8. https://github.com/Plachtaa/seed-vc
9. https://github.com/Mr-CoderA/openaccent
10. https://deepwiki.com/plachtaa/seed-vc/5-real-time-voice-conversion

Licence files read directly: `raw.githubusercontent.com` `LICENSE` for
Plachtaa/seed-vc (GPL-3.0), bshall/kNN-VC (MIT),
RVC-Project/Retrieval-based-Voice-Conversion-WebUI (MIT), Mr-CoderA/openaccent (MIT).
