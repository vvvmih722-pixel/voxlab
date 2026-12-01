# Compliance note

Research deliverable B. Short, factual, and scoped to using a voice changer with
browser-based call-centre dialers.

**This is research, not legal advice.** Have your own compliance or legal function
sign off before using this on recorded outbound campaigns.

---

## 1. Chrome Web Store policy (applies at M2)

The extension must satisfy:

- **Single purpose.** One clear job: process the microphone. No unrelated
  features bundled in.
- **No unused permissions.** Reviewers check that every declared permission maps
  to a visible feature. Excessive permissions is a named rejection category.
- **Listing must match behaviour.** Deceptive or misleading functionality is an
  egregious-violation category, not a warning.
- **No remote code.** All logic ships in the package. No CDN scripts, no `eval`.
- **Privacy policy and prominent disclosure** if any user data is collected.
  VoxLab collects none, which should be stated explicitly and truthfully.
- **Broad host permissions slow review.** This is the practical reason the
  allowlist requirement matters, on top of the security reason.

VoxLab's mitigations are already structural: an audio-only single purpose, a
configurable exact-host allowlist, no remote code, and a CI guard
(`scripts/guard-allowlist.mjs`) that fails the build on `<all_urls>`, `*://*/*`
or any other catch-all pattern.

---

## 2. WhatsApp terms (applies if `web.whatsapp.com` is allowlisted)

WhatsApp's Terms of Service prohibit accessing, using, adapting or modifying the
Services "in impermissible or unauthorized manners", reverse engineering, and
building unauthorized interacting software. Meta reserves the right to suspend or
terminate access.

**The important distinction:** a microphone-side extension processes *your own
audio before the browser receives it*. It does not modify WhatsApp's code, read
messages, scrape data, or automate sending. That is materially different from
modified clients (GB WhatsApp, WhatsApp Plus) and bulk-messaging bots, which Meta
actively detects and bans.

It is still not explicitly blessed by Meta. Risk is lower, not zero.

**Design rules that keep it on the right side of that line:**

1. Audio only. Never read, store or send message content.
2. User-initiated per host. Off by default.
3. Zero automation. No scripted sends, no bulk actions, no session scraping.
4. No DOM mutation beyond the audio patch.

---

## 3. ViciDial

ViciDial is self-hosted GPL software. There is no vendor ToS barrier to processing
your own microphone.

What governs instead:

- Your **employer's or client's contract** and campaign rules.
- Campaign-level recording settings (recording is commonly on by default).
- Any client-mandated disclosure script.

Check those before deployment. They are the real constraint, not the software
licence.

---

## 4. Recording consent

- **US federal baseline:** one-party consent (18 U.S.C. § 2511).
- **All-party ("two-party") states:** roughly a dozen, including California,
  Florida, Pennsylvania, Illinois, Washington, Maryland, Massachusetts,
  Connecticut, Nevada, New Hampshire, Montana and Delaware. Details and
  exceptions differ; California Penal Code § 632 / § 632.7 and Florida § 934.03
  are the commonly cited provisions.
- **Interstate calls:** the stricter state's rule can govern.
  *Kearney v. Salomon Smith Barney* is the standard reference.
- **Practical rule:** give a clear verbal disclosure **before** the substantive
  conversation, on inbound and outbound calls. Employees are parties to the call
  too.
- Your own jurisdiction and your customers' jurisdictions both apply. Being
  outside the US does not exempt calls into it.

Note that consent to **record** and consent to **modify your voice** are separate
questions. A recording notice does not automatically cover voice manipulation.

---

## 5. EU AI Act, Article 50

Applicable since **2 August 2026**.

- **Deployers** must disclose AI-generated or manipulated audio that constitutes a
  deepfake.
- **Providers** must mark synthetic output in a machine-readable way. Systems
  already on the market before the applicability date have a grace period to
  **2 December 2026** (Reg. (EU) 2026/1744, art. 111(4)).
- **Assistive editing that does not substantially change the input is exempt**,
  and standard de-noising or repair is generally not treated as manipulation.
- Penalties reach **€15 million or 3% of worldwide turnover**.
- A Transparency Code of Practice was published 10 June 2026.

**Implication for this project:** plain DSP pitch, formant and effect processing
is arguably standard editing and lower-risk. **Neural voice cloning or accent
conversion is much more likely to be in scope.** That is an additional reason to
keep VoxLab DSP-only — see `ACCENT-FEASIBILITY.md`.

This is a fast-moving area and the boundary is not settled. Get advice before
deploying to EU customers.

---

## 6. Deception and employment risk

- **Impersonating a specific person**, or deceiving a customer about identity or
  other material facts, can create fraud liability regardless of recording
  consent.
- **Accent neutralisation is publicly contested** as discriminatory. Requiring
  agents to sound like a particular nationality carries reputational and
  employment-law risk. This is a reason to keep any such tool voluntary and
  agent-controlled rather than mandated.
- The tool is designed for the agent to control. There is no remote
  configuration, no management override and no telemetry in this repository.

---

## 7. Pre-deployment checklist

- [ ] Legal/compliance sign-off obtained for the specific campaigns.
- [ ] Recording disclosure script agreed and used before substantive talk.
- [ ] Jurisdictions of both parties checked, stricter rule applied.
- [ ] Dialer/client contract reviewed for voice-modification rules.
- [ ] Extension allowlist populated with exact hostnames only.
- [ ] Chrome Web Store listing matches actual behaviour; privacy policy published.
- [ ] Agents informed, and use is voluntary.
- [ ] No audio leaves the device (verify: no network requests after page load).

---

## 8. Sources

- Chrome Web Store program policies and review process
  (`developer.chrome.com/docs/webstore/program-policies`), plus published
  rejection-code summaries.
- WhatsApp Terms of Service (`whatsapp.com/legal/terms-of-service`) and Business
  Terms enforcement sections.
- US call-recording consent summaries and *Kearney v. Salomon Smith Barney*.
- EU AI Act Article 50 coverage and the Transparency Code of Practice.

Statutory and vendor primary texts were consulted via secondary summaries in
places. **Verify against the primary source before relying on any specific
provision.**
