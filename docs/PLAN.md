# DawaDost: technical overview, gaps and implementation plan

Living document, updated as decisions are made. Last updated: **2026-12-12**.
Related: [README](../README.md) (setup, safety model) · [PROGRESS](../PROGRESS.md) (what's built) · [STRATEGY](STRATEGY.md) (business model, roadmap stages).

**Status in one line:** the hackathon prototype works end to end in mock mode (36/36 tests pass).
The real providers have never been run against live APIs. There's no backend, no login, and no
reminders while the app is closed, so it isn't fit for real patients yet.

---

## 1. Technical overview

### Stack
| Layer | Choice | Where |
|---|---|---|
| Front end | Vite 8, React 19, TypeScript (strict), Tailwind v4 | [src/](../src/) |
| State | Zustand, saved to IndexedDB (`idb-keyval`), **on the device only** | [src/store/store.ts](../src/store/store.ts) |
| Validation | Zod schemas shared by browser and API | [shared/](../shared/) |
| API | Vercel Node functions (`/api/*`); local dev via Vite middleware | [api/](../api/) |
| Tests | Vitest: pipeline, chemist flow, WAV encoding, API guards | `*.test.ts`, [test/](../test/) |
| Deploy | Vercel, https://dawa-dost-two.vercel.app (all mock) | [vercel.json](../vercel.json) |

### Providers (env-selected; any failure falls back to the mock)
| Capability | Real provider | Mock | Server route |
|---|---|---|---|
| Speech-to-text | Wispr Flow REST (16 kHz mono WAV, base64; language list + medicine-name dictionary) | Demo utterance picker | [api/transcribe.ts](../api/transcribe.ts), [api/warmup.ts](../api/warmup.ts) |
| LLM | Anthropic `claude-opus-5-5` (structured outputs, `low`/`medium` effort), OpenAI, Gemini | Rule-based interpreter | [api/llm.ts](../api/llm.ts), [api/_lib/llm/](../api/_lib/llm/) |
| Text-to-speech | Browser `speechSynthesis` only (`hi-IN`/`en-IN`, rate 0.9) | n/a | none: [webSpeech.ts](../src/providers/tts/webSpeech.ts) |
| SMS | Twilio (only the demo caregiver and chemist numbers) | SMS log panel | [api/sms.ts](../api/sms.ts) |

A provider counts as live only when its env var **and** key are set ([env.ts](../api/_lib/env.ts)). Keys never reach the browser.

### Patient question flow ([pipeline.ts](../src/conversation/pipeline.ts))
1. Record (MediaRecorder) → convert to 16 kHz WAV → `/api/transcribe` (Wispr) → raw transcript shown as "Heard".
2. **Emergency check** (fixed phrase list, before any LLM call) → full-screen panel with 108 and a caregiver SMS.
3. **Unverified check**: a medicine named but not verified → refuse and offer "Call chemist".
4. **Interpret**: the LLM only classifies the question and matches a medicine (`intent`, `candidateMedicineIds`, `language`).
5. **State machine**: answer / confirm / choose between medicines / refer / unclear; 2 failures → tappable options.
6. **Reply**: fixed Hindi or English templates fill in dose and timing from the record ([replyBuilder.ts](../src/conversation/replyBuilder.ts)) → reply card + spoken answer → side effects (mark taken, play recording, explanation, refill SMS).
   - The LLM "simple explanation" is rejected if it contains any digit or runs past 300 characters ([api/llm.ts:85](../api/llm.ts#L85)), and the template dose line is always added after it.

### Chemist flow ([Chemist.tsx](../src/screens/Chemist.tsx), [domain/chemist.ts](../src/domain/chemist.ts))
Photo → resize to 1600 px → vision LLM extraction (`op: 'extract'` → fields + `needsReview`) → **Unverified** cards
(unclear fields red and blocking) → optional voice note → LLM merge → field changes highlighted, accepted one by one → verify
with role and name.

### Reminders ([scheduler.ts](../src/store/scheduler.ts))
Runs in the browser on the demo clock, so it **only works while the app is open**. Replies "le li" / "baad mein" / "khatam" mean
taken / snooze / finished; "finished" sends a refill SMS. A dose becomes unconfirmed after 30 minutes.

---

## 2. Gaps register

Priority: **P0** = a safety risk or blocks real use · **P1** = needed before a pilot · **P2** = quality or scale · **P3** = nice to have.
Status: `open` · `in progress` · `done` · `decided` (decision recorded, work pending).

| ID | P | Area | Gap | Evidence | Status |
|---|---|---|---|---|---|
| G1 | P0 | Data | No backend storage or sync. All data is in one browser's IndexedDB, so the chemist has to verify **on the patient's phone**. | No storage in `api/`; [store.ts](../src/store/store.ts) | open |
| G2 | P0 | Safety / auth | No identity for the verifier: "Verify as Chemist" accepts any typed name. | [chemist.ts:130](../src/domain/chemist.ts#L130) | open |
| G3 | P0 | Safety / STT | Patient STT failure falls back to the **last demo utterance**, so the app answers a different question. | [providers/index.ts:39-54](../src/providers/index.ts#L39-L54) | open |
| G4 | P0 | Safety / STT | Chemist voice note: an empty or failed transcription is replaced by the **sample text** and can be merged into a real record. | [store/chemist.ts:52](../src/store/chemist.ts#L52) | open |
| G5 | P0 | Reminders | Reminders fire only while the app is open and in the foreground; no service worker, push or server schedule. | [scheduler.ts](../src/store/scheduler.ts) | open |
| G6 | P1 | TTS | Missing Hindi voice on a phone isn't detected or reported; `hasVoiceFor()` is never called. | [webSpeech.ts](../src/providers/tts/webSpeech.ts) | open |
| G7 | P1 | Languages | kn/ta/te are in the language types but have no templates, so those patients get English replies. | [lang.ts:58](../src/conversation/lang.ts#L58) | open |
| G8 | P1 | Extraction | No drug-list check, no check of strength against known strengths, no dose/frequency sanity limits; lookalike names aren't caught. | [prompts.ts:25-38](../api/_lib/llm/prompts.ts#L25-L38) | open |
| G9 | P0 | Integration | Real providers never run against live APIs: Wispr endpoint, payload and WAV vs PCM; Hindi/Hinglish accuracy; LLM extraction accuracy; Twilio. | [PROGRESS.md](../PROGRESS.md) | open |
| G10 | P1 | Security | `/api/llm`, `/api/transcribe`, `/api/warmup` and `/api/sms` have no login and no rate limit, so anyone can spend the provider quota. | [api/](../api/) | open |
| G11 | P1 | SMS | Indian SMS needs DLT registration; a Twilio trial only reaches verified numbers. | PROGRESS | open |
| G12 | P1 | Engineering | No CI pipeline, linter or formatter. | No `.github/` | open |
| G13 | P1 | Testing | No end-to-end or real-device tests (Android Chrome, iOS Safari): mic, audio unlock, TTS voices. | 4 unit test files only | open |
| G14 | P2 | Ops | No error tracking or provider latency and failure metrics. | n/a | open |
| G15 | P2 | Offline | No PWA or offline shell for patchy networks. Overlaps G5. | No manifest or service worker | open |
| G16 | P2 | Accessibility | No accessibility audit for elderly or low-literacy users (contrast, font size, screen readers). | n/a | open |
| G17 | P1 | Compliance | DPDP Act: consent, how long data is kept, whether LLM/STT providers keep data, privacy notice. | n/a | open |
| G18 | P1 | Clinical | No clinician sign-off on reply templates; no record of who changed which field and when. | [replyBuilder.ts](../src/conversation/replyBuilder.ts) | open |
| G19 | P2 | Workflow | Remote verification: patient or caregiver photographs the prescription, chemist approves remotely. Depends on G1, G2. | n/a | open |
| G20 | P2 | Extraction UX | No crop of the source image next to each field; no "approve all clean cards". | n/a | open |
| G21 | P2 | Process | No BMAD documents, agent rules or `CLAUDE.md`; work goes from phases straight to code. | No `docs/` before this file | in progress (D3) |
| G22 | P3 | TTS | Voice quality depends on the device; no cloud voice option behind `TextToSpeech`. **Becomes P1 when the WhatsApp plan starts** (voice replies generated on the server; see PLAN-whatsapp.md). | [interfaces.ts](../src/providers/interfaces.ts) | open |
| G23 | P2 | Latency | `claude-opus-5-5` may add 2–4 s per question; no latency budget or measurement. | PROGRESS | open |
| G24 | P1 | Channel | No WhatsApp channel (planned as the main patient channel). | Tracked separately in [PLAN-whatsapp.md](PLAN-whatsapp.md) | planned (D4) |

---

## 3. Implementation plan

Milestones are ordered by risk. M0 and M1 need no new infrastructure and can start now. M2 unblocks most of the rest.

### M0: Safety quick fixes (≈1 day, no infra)
- [ ] **G3** Outside demo mode, an STT failure returns empty text, and the app replies "I didn't catch that" with a retry or type-instead option. Mock fallback stays only when the demo toggle is on.
- [ ] **G4** Chemist voice note: empty or failed transcription → error with a re-record option; never fall back to the sample text when real STT is on.
- [ ] **G6** Call `hasVoiceFor(lang)` at Start and on language change; show a warning card and instructions to install the voice, and keep the text reply visible.
- [ ] **G12** GitHub Actions: `npm ci && npm run typecheck && npm test` on every push and PR; add a linter.
- [x] **G21** Add `CLAUDE.md` with the safety rules as rules agents must not break:
  - the LLM never writes dose text;
  - only verified medicines reach the interpreter;
  - the emergency check runs before the LLM;
  - a medicine is never identified by appearance alone.
- **Done when:** unit tests cover the failure paths for G3 and G4, and CI is green.

### M1: Live provider validation (≈2–3 days, needs keys)
- [ ] **G9** Wispr: confirm endpoint, payload and WAV support; record 30 Hindi/Hinglish/English questions and measure word accuracy and medicine-name hits.
- [ ] **G9** Extraction test set: 20–30 anonymised real prescriptions (printed and handwritten) with correct answers; measure field accuracy and how well `needsReview` catches errors.
- [ ] **G9** Twilio send to a verified number.
- [ ] **G23** Measure p50/p95 for each step (STT, interpret, reply); set a latency target (e.g. < 3 s to start speaking) and pick the model or effort level that meets it.
- **Done when:** a written report with accuracy and latency numbers exists, and a go/no-go decision on each provider is recorded in §4.

### M2: Backend, identity, audit (≈1–2 weeks)
- [ ] **G1** Server storage for patients, medicines, versions and dose logs; sync to the device; keep IndexedDB as an offline cache.
- [ ] **G2** Logins with roles: chemist / doctor / caregiver / patient. Verification is tied to an authenticated user (and ideally a registered pharmacy or licence number).
- [ ] **G10** Require a session on all `/api/*` routes; rate-limit per user and per IP.
- [ ] **G18** Audit log for every field change and verification (who, when, before and after).
- **Decisions needed:** database and auth provider (see Q1, Q2).

### M3: Reliable reminders (≈1 week, depends on M2)
- [ ] **G5 / G15** PWA (manifest + service worker) + Web Push; reminder schedule runs on the server.
- [ ] Escalation: no answer to a push within N minutes → SMS or voice call to the patient, then to the caregiver.
- [ ] Device tests: iOS needs the PWA installed to the home screen to receive Web Push.

### M4: Extraction hardening (≈1 week)
- [ ] **G8** Check against a drug list (Indian brands and generics): unknown name, strength that doesn't exist, lookalike names → flag.
- [ ] **G8** Sanity limits on dose count, frequency and duration → flag even when the model is confident.
- [ ] **G20** Show the cropped source region next to each field; "Approve all" when nothing is flagged.
- [ ] **G19** Remote flow: patient or caregiver uploads the photo → it goes to the linked chemist's queue → they approve → the patient's device syncs.

### M5: Languages and voice (≈1 week per language, including review)
- [ ] **G7** Templates for kn / ta / te, reviewed by native speakers; extend the interpreter's language rules and tests.
- [ ] **G22** Optional cloud voice behind `TextToSpeech` for devices without a good local voice.

### M6: Pilot readiness
- [ ] **G17** DPDP: consent screen, data-retention policy, provider data-retention agreements, privacy notice.
- [ ] **G18** Clinician review and sign-off of every reply template.
- [ ] **G11** DLT registration for SMS templates.
- [ ] **G13** Playwright end-to-end tests plus a real-device test checklist.
- [ ] **G14** Error tracking and provider metrics (latency, failure rate, fallback rate).
- [ ] **G16** Accessibility audit with elderly users.

### M7: WhatsApp channel → see [PLAN-whatsapp.md](PLAN-whatsapp.md)
Not part of the web MVP. Tracked in its own plan (phases W0–W7, work items WA-*). Its long-lead items (Meta policy check, business verification) can start alongside the MVP.

### Process track: lighter BMAD (decided, D3)
Adopt the parts that protect safety and give agents shared context; skip the role-by-role handoffs for now.
- [x] **G21 (M0)** [CLAUDE.md](../CLAUDE.md) with the safety rules + [architecture.md](architecture.md) written up from the code; story template in [stories/_template.md](stories/_template.md).
- [ ] **G21 (from M2)** One story file per piece of work (`docs/stories/`), with acceptance criteria.
- [ ] **G21 (from M2)** QA gate: risk profile + test design for any change to `pipeline`, `replyBuilder`, `emergency` or extraction.
- [ ] **G21 (before M2)** Tools that carry out the gate (also reused by the WhatsApp plan):
  - `safety-gate` skill (`.claude/skills/safety-gate/SKILL.md`): the CLAUDE.md gate as a step-by-step checklist with commands, PASS/CONCERNS/FAIL criteria, and the result format written into the story.
  - `safety-qa` subagent (`.claude/agents/safety-qa.md`): runs the gate on a story or diff; may edit tests and the story's QA section only, never app code.
  - Golden conversation tests: scripted conversations from `src/conversation/utterances.ts`, with expected `Reply` objects saved and checked on every change (Hindi + English). The WhatsApp plan later extends these into web-vs-WhatsApp parity tests (`parity-testing` skill).
- [ ] **G21 (before pilot)** Requirement → test traceability for each safety claim in the README.
- **Move to full BMAD** (PRD, separate PO/SM roles, document splitting, BMAD config) if more developers or agents work in parallel, or a pilot partner or regulator needs formal traceability.

---

## 4. Decisions log

| # | Date | Decision | Why |
|---|---|---|---|
| D1 | 2026-12-12 | Prescriptions are entered **automatically** from a photo, but a chemist, doctor or caregiver **must still approve** before a medicine is used. Aim for one-tap approval when nothing is flagged. | A misread strength or lookalike drug becomes a confident spoken instruction to an elderly patient; approval gives a named, accountable person. |
| D2 | 2026-12-12 | Use **vision-LLM extraction**, not classic OCR plus parsing. | Handwritten Indian prescriptions and abbreviations (1-0-1, BD, AC/PC); a vision model reads them and returns structured fields in one step. Already built. |
| D3 | 2026-12-12 | Adopt a **lighter BMAD**: `CLAUDE.md` + architecture doc now; story files + a QA gate on safety code from M2; requirement → test traceability before the pilot. No separate PO/SM/Analyst roles, document splitting or BMAD config. Revisit if more developers or agents work in parallel, or a partner or regulator needs formal traceability (Q6). | One developer plus an agent on ≈3k lines doesn't need the full handoff chain; the value is in shared written context for agents and gates on the safety code. |
| D4 | 2026-12-12 | **WhatsApp will be the main patient channel** (no install, no patient onboarding); the web app becomes the chemist console + fallback. Work continues on the web MVP for now; WhatsApp gets its own plan: [PLAN-whatsapp.md](PLAN-whatsapp.md). | Fits how the target users already communicate; keeps this plan focused on the MVP. |

## 5. Open questions
- **Q1** Database: Postgres (e.g. Neon via the Vercel Marketplace) or a backend-as-a-service like Supabase?
- **Q2** Auth: phone OTP, which suits patients and chemists in India, vs an email/social provider? How is a chemist's licence verified?
- **Q3** Who is the pilot partner (pharmacy chain, clinic, NGO)? That sets which languages and devices come first.
- **Q4** Is a cloud voice service acceptable on cost and privacy, or must voice stay on the device?
- ~~**Q5** Process: lighter BMAD or full BMAD?~~ Answered: lighter (D3).
- **Q6** Could DawaDost count as a medical device under Indian rules (it reads back dosing information)? If so, formal
  requirement → test traceability is needed before a pilot.

## 6. Changelog
- **2026-12-12:** Added STRATEGY.md (B2B2C, roadmap stages, pilot hypotheses) and a strategy deck; linked here.
- **2026-12-12:** Added the `safety-gate` skill, `safety-qa` agent and golden conversation tests to the process track (before M2); they were only in PLAN-whatsapp.md.
- **2026-12-12:** D4: WhatsApp is the future main channel; moved its details (M7, Q7–Q9) to PLAN-whatsapp.md; G24 now points there.
- **2026-12-12:** WhatsApp channel proposed: G24, milestone M7, Q7–Q9; G22 becomes P1 if M7 goes ahead.
- **2026-12-12:** D3 lighter BMAD decided; added CLAUDE.md, docs/architecture.md, docs/stories/_template.md; G21 in progress; Q5 closed.
- **2026-12-12:** Process track changed to a lighter BMAD (recommendation, pending Q5); added Q5 and Q6.
- **2026-12-12:** Document created from the repo review: overview, gaps G1–G23, milestones M0–M6, decisions D1–D2.
