# Report B — Compliance note: voice changers in browser dialers

Short and factual. Verified 2026-12-01. **Not legal advice** — get counsel for
your specific jurisdictions before deploying on live customer calls.

## 1. Platform terms of service

### WhatsApp Web — the real risk in your allowlist

WhatsApp's Terms bar using the service in ways that involve unauthorized
interacting software, and Meta may **limit, throttle, suspend or terminate**
accounts for breach.
[1](https://www.weddingkart.co/blog/why-whatsapp-blocks-automation-tools)
[2](https://cartsaver.net/help/official-whatsapp-api-vs-unofficial-workarounds-why-your-business-number-is-at-risk/)

The distinction that decides your risk:

| Behaviour | Risk |
| --- | --- |
| Processing **your own microphone audio** before WhatsApp receives it | **Materially lower.** No scraping, no message injection, no modified client, no automation |
| Automating sends, scraping the DOM, injecting messages, modified clients | **High.** Named violation; bans are often sudden and unappealable |

VoxLab's M2 design is deliberately in the first row: **audio only,
user-initiated, zero automation, zero message injection, narrow allowlist.**

**But it is not explicitly blessed.** Meta's detection targets "non-standard
client behaviour", and a content script that patches `getUserMedia` is a
modification to page behaviour. Nothing in the published terms carved out
mic-side DSP. Treat WhatsApp as **elevated risk**, tell the user plainly, and
consider whether a business-critical number should be exposed to it at all.
[3](https://tisankan.dev/whatsapp-automation-how-do-you-stay-unbanned/)

### ViciDial / browser dialers

No public ToS restriction on processing your own mic audio — it is your
infrastructure. The obligations that bite are **employer policy, client
contracts, and recording law**, not platform terms. If the dialer is hosted by a
client, their acceptable-use policy governs.

### Chrome Web Store

Relevant rejection codes for this design: **Purple Potassium** (excessive or
unused permissions), **Red Nickel** (deceptive behaviour), **Blue Argon** (remote
code), **Purple Lithium/Nickel** (privacy policy / prominent disclosure),
**Red Magnesium** (single purpose). A narrow, runtime-configurable allowlist and
a plain description of what the extension does are the mitigations. Never
`<all_urls>`.

## 2. Recording consent

| Layer | Rule |
| --- | --- |
| **US federal** | One-party consent, 18 U.S.C. § 2511 — you may record a call you are on [4](https://leadcompliant.com/articles/state-laws/federal-law-recording-phone-calls) |
| **US all-party states** | ~11 states require **every** party: CA, CT, FL, IL, MD, MA, MI, MT, NH, OR, WA. Treat **PA** as all-party too [4](https://leadcompliant.com/articles/state-laws/federal-law-recording-phone-calls) |
| **Interstate** | Courts may apply the **stricter** state. *Kearney v. Salomon Smith Barney*, 39 Cal. 4th 95 (2006): California's rule applied to a Georgia recorder calling California [5](https://www.trailercast.io/resources/call-recording-consent) |
| **Penalties** | CA Penal Code § 637.2: **$5,000 per violation** or 3× actual damages, whichever is greater [6](https://www.topcalls.ai/blog/recording-consent-states) |

**Operational rule:** announce recording **before any substantive conversation**,
on every call, and log it. One announcement costs nothing; a violation costs
thousands per call. If you cannot geolocate every participant, default to
all-party notice.
[5](https://www.trailercast.io/resources/call-recording-consent)

Note Pennsylvania has been read to require **affirmative consent**, not merely
notice — a verbal announcement alone may not suffice there.
[5](https://www.trailercast.io/resources/call-recording-consent)

Egypt-based agents calling US customers are squarely in the interstate
scenario: your location does not shield you from the destination state's law.

## 3. AI disclosure — EU AI Act Article 50

**Article 50 has applied since 2 August 2026.** It was not deferred by the
Digital Omnibus (which moved the high-risk regime, not this).
[7](https://www.regulation-ai.eu/en/transparency-obligations/)

| Paragraph | Duty | Who |
| --- | --- | --- |
| 50(2) | Mark synthetic audio machine-readable | **Provider** — grace to **2 Dec 2026** only for systems already on market before 2 Aug 2026 |
| 50(4) | Disclose deepfake audio, **audibly** for audio | **Deployer** — applies now |

Two points that decide whether VoxLab is in scope:

- **Assistive editing that does not substantially change the input is exempt**
  from the 50(2) marking duty.
  [8](https://presenc.ai/research/eu-ai-act-article-50-transparency-2026)
- A deepfake is content resembling real persons that **would falsely appear
  authentic**. Pitch/formant shifting of your own live voice, disclosed, is a
  much weaker case than a synthetic voice impersonating someone.

**Practical stance:** pitch/timbre DSP on your own voice is plausibly assistive
editing. **Accent conversion or voice cloning is not** — it changes perceived
identity and pronunciation, and would need audible disclosure. If you ever add
a neural accent stage, add the disclosure with it.

## 4. Rules this project follows

1. **Audio only.** Never automate sends, never inject messages, never scrape.
2. **User-initiated.** Processing starts on an explicit click, never silently.
3. **Narrow allowlist**, runtime-editable, never `<all_urls>`.
4. **On-device.** No audio leaves the machine; no telemetry.
5. **Honest labelling.** Natural is timbre-only, never "accent softening".
6. **Warn about WhatsApp risk** in the extension UI before enabling that host.
7. **Recording is explicit.** Nothing is captured until Record is pressed.
8. **Recommend verbal disclosure** on recorded calls, before substantive talk.

## Sources

1. https://www.weddingkart.co/blog/why-whatsapp-blocks-automation-tools
2. https://cartsaver.net/help/official-whatsapp-api-vs-unofficial-workarounds-why-your-business-number-is-at-risk/
3. https://tisankan.dev/whatsapp-automation-how-do-you-stay-unbanned/
4. https://leadcompliant.com/articles/state-laws/federal-law-recording-phone-calls
5. https://www.trailercast.io/resources/call-recording-consent
6. https://www.topcalls.ai/blog/recording-consent-states
7. https://www.regulation-ai.eu/en/transparency-obligations/
8. https://presenc.ai/research/eu-ai-act-article-50-transparency-2026
