# DawaDost on WhatsApp: channel plan

Separate living plan for moving the patient experience to WhatsApp. Last updated: **2026-12-12**.
Related: [PLAN.md](PLAN.md) (web MVP; IDs `G*`, `M*`, `D*`) · [STRATEGY.md](STRATEGY.md) (why WhatsApp: pilot stage) · [architecture.md](architecture.md) · [CLAUDE.md](../CLAUDE.md).

**Goal:** WhatsApp becomes the **main patient channel**. Patients just message a number: no app, no install, no
patient onboarding screens. The web app becomes the **chemist console + fallback**.

**Timing:** not started. Current work continues on the web MVP ([PLAN.md](PLAN.md)). This plan starts once the
MVP is done, except the long-lead items marked ⏱, which are worth starting early.

IDs in this file: work items `WA-*`, phases `W*`, decisions `WD*`, questions `WQ*`. Items from the main plan keep their `G*/M*` IDs.

---

## 1. Target design

```
Patient (WhatsApp voice / text / button)
   │
   ▼
WhatsApp provider (Twilio sandbox → Meta Cloud API or Twilio sender)
   │  webhook
   ▼
/api/whatsapp ── check signature ── reply 200 at once ── queue job (ignore duplicates by message id)
   │
   ▼  worker
 media download (OGG/Opus) → ffmpeg → 16 kHz WAV → STT (Wispr)
   │
   ▼
ConversationService.handle({ patientId, transcript, via })   ◄── shared with the web app
   │   ports: Storage · Llm · Clock · (no browser)
   │   runs src/conversation/pipeline.ts unchanged (safety rules 1–10)
   ▼
Reply { kind, text, lang, medicineIds, choices, buttons }
   │
   ▼  WhatsApp renderer
 text  +  voice note (server-side voice output → OGG/Opus)  +  strip photos  +  reply buttons / list
```

### What carries over and what changes
| Part | Web app today | WhatsApp |
|---|---|---|
| `src/conversation/`, `src/domain/` | Pure, no browser use | **Reused as is** |
| `src/store/conversation.ts` (orchestration) | Mixed with Zustand + browser voice (26 references) | Pulled out into a `ConversationService` with ports (WA-3) |
| State (medicines, conversation state, dose log) | IndexedDB, one device | Server database, keyed by patient phone (needs main-plan **G1/M2**) |
| STT | Browser WebM/MP4 → WAV | OGG/Opus → WAV on the server (ffmpeg) |
| Voice output | Browser speech | **Server-side voice** → OGG/Opus voice note (main-plan **G22 becomes P1**) |
| Choices / Yes-No | Tappable photo buttons | Reply buttons (max 3) / list messages + photos |
| Emergency | Full-screen panel, 10 s silence timer | High-priority text + tap-to-call 108, caregiver alert; "no reply in about 2 minutes" |
| Reminders | In the browser, app must be open (G5) | **Utility template messages** sent from a server schedule; replied to by button or voice |
| Patient onboarding | Start screen, mic permission, on-device data | Chemist registers the number at verification → opt-in template → done |
| Chemist | Web screen | Web console stays; can also send the prescription photo over WhatsApp (WA-11) |

### Platform constraints (check each against current Meta docs; marked ✱)
- ✱ **24-hour window:** free-form replies only within 24 h of the patient's last message; outside it, only pre-approved templates (reminders, opt-in).
- ✱ **Templates** must be approved for each language (hi/en) and cost money per message; check current India pricing.
- ✱ **Interactive limits:** 3 reply buttons; list messages for more options.
- ✱ **Policy:** Meta restricts general-purpose AI chatbots and prescription-drug commerce. DawaDost is a single-purpose assistant reading back verified records; confirm it's allowed (WQ1) before production.
- **Privacy:** messages are decrypted at the provider (Meta or Twilio), so add this to DPDP consent (main-plan G17).

---

## 2. Work items

| ID | Work | Depends on | Phase | Status |
|---|---|---|---|---|
| WA-1 ⏱ | Check Meta WhatsApp Business policy for DawaDost (AI + health) | none | W0 | open |
| WA-2 ⏱ | Start Meta business verification, dedicated number, display name | none | W0 | open |
| WA-3 | Pull `ConversationService` out of `store/conversation.ts`, with `Storage`, `Llm`, `Clock`, `Speech` ports; web app unchanged | none | W2 | open |
| WA-4 | Parity tests: same transcripts → same `Reply` through the web and server paths | WA-3 | W2 | open |
| WA-5 | Webhook `/api/whatsapp`: signature check, reply 200 at once + queue, ignore duplicates, rate limit | none | W1/W4 | open |
| WA-6 | Server audio: OGG/Opus → 16 kHz WAV for STT; voice output → OGG/Opus voice note | G22 | W1/W4 | open |
| WA-7 | WhatsApp renderer: `Reply` → text + voice note + photos + buttons/list | WA-3 | W4 | open |
| WA-8 | Server state: patients by phone, medicines, conversation state, dose log, opt-in | **G1/M2** | W3 | open |
| WA-9 | Emergency on WhatsApp (QA gate required) | WA-7 | W4 | open |
| WA-10 | Reminders via utility templates + escalation to the caregiver; replies by button or voice | WA-8, WA-2 | W5 | open |
| WA-11 | Chemist/caregiver sends the prescription photo over WhatsApp → extraction → link to review and approve | WA-8, G2 | W6 | open |
| WA-12 | Opt-in / opt-out flow; patient onboarding = chemist registers the number at verification | WA-8 | W3 | open |
| WA-13 | Templates (hi/en): opt-in, reminder, refill, emergency follow-up; submit for approval | WA-2 | W5/W7 | open |
| WA-14 | Latency budget and measurement for each step (download, STT, LLM, voice, upload); target < 8 s from voice note to reply | WA-5 | W1 | open |

---

## 3. Phases

### W0: Prerequisites (⏱ start early, alongside the web MVP; needs no code)
- [ ] WA-1 policy check → record the result as WD-1.
- [ ] WA-2 Meta business verification + number (can take days to weeks).
- [ ] WQ2: choose the production provider.
- **Done when:** the policy is confirmed OK and verification is under way.

### W1: Spike (proves the round trip; no backend needed)
- [ ] Twilio WhatsApp sandbox → `/api/whatsapp` → OGG→WAV → Wispr → `runPipeline` on **seed data** → text reply.
- [ ] WA-14 latency numbers for each step.
- **Done when:** a Hindi voice note gets a correct template answer on a real phone; latency is recorded here.

### W2: Make the core independent of the channel (no behaviour change)
- [ ] WA-3 `ConversationService` + ports; the web app runs on it with an IndexedDB storage adapter.
- [ ] WA-4 parity tests using `src/conversation/utterances.ts` (utterances 1–11 + follow-ups).
- **Done when:** all existing tests + parity tests pass; the web app behaves the same (manual demo script in README).

### W3: Server state + onboarding (shares main-plan M2)
- [ ] WA-8 schema + server storage adapter for `ConversationService`.
- [ ] WA-12 opt-in, and the chemist registering the patient's number at verification.
- **Done when:** a patient verified on the web console gets a WhatsApp opt-in and can ask a question.

### W4: Full WhatsApp channel
- [ ] WA-5 hardened webhook, WA-6 voice note replies, WA-7 renderer (buttons, lists, photos), WA-9 emergency.
- **Done when:** the README demo script (steps 2, 3, 5) works entirely over WhatsApp; QA gate PASS on rules 1–10.

### W5: Reminders on WhatsApp
- [ ] WA-10, WA-13 reminder/refill templates; server schedule; "le li / baad mein / khatam" as buttons + voice.
- **Done when:** a dose reminder arrives with the app closed, and "le li" marks the dose taken; escalation reaches the caregiver.

### W6: Chemist over WhatsApp
- [ ] WA-11 photo → extraction → review link → approve → the patient is told.

### W7: Production
- [ ] Production number + approved templates (WA-13), consent text (G17), rate limits (G10), monitoring (G14), pilot.

---

## 4. Agents, skills and orchestrator (for the technology transfer)

The work is mostly **careful transfer**: the same behaviour on a new channel, with safety parity. The agents split it so that
each one has a narrow job and a clear handoff, and a single orchestrator enforces order and gates.

**Constraint:** in Claude Code, subagents can't start other subagents. So the **orchestrator is a skill run in the
main session**, and it hands work to the subagents below.

### Orchestrator: skill `/wa-orchestrate` → `.claude/skills/wa-orchestrate/SKILL.md`
- **Reads:** this file, `CLAUDE.md`, `docs/stories/`.
- **Loop:** pick the next open WA item whose dependencies are done → have `wa-architect` write a story file (`docs/stories/WA-n.md`) →
  hand it to the right builder agent → run `safety-qa` for the gate → if PASS: tick the item, add a changelog line here,
  report to the user; if CONCERNS/FAIL: send it back to the builder with the gate findings (max 2 rounds, then stop and ask the user).
- **Guards:** never starts a W-phase before the previous phase is done; never edits safety code itself; never
  commits without the user's OK; stops at any item that needs a decision (WQ*) and asks.

### Subagents → `.claude/agents/<name>.md`
| Agent | Job | Tools | Writes | Never |
|---|---|---|---|---|
| `wa-architect` | Designs ports, schemas and the Reply → WhatsApp mapping; writes story files with acceptance criteria and a risk note | Read, Grep, Glob, Write (docs only) | `docs/stories/WA-*.md`, `docs/whatsapp/*.md` | Edits code |
| `core-porter` | WA-3/WA-4: pulls `ConversationService` out with ports; keeps the web app identical; writes parity tests | Read, Edit, Write, Bash (test/typecheck) | `src/core/**`, `src/store/**`, tests | Changes reply text or the pipeline order |
| `wa-channel-dev` | WA-5/7/9/10/12: webhook, signature check, queue, renderer, templates, opt-in | Read, Edit, Write, Bash | `api/whatsapp*.ts`, `api/_lib/whatsapp/**`, tests | Puts dose or timing text anywhere except `replyBuilder` templates |
| `voice-dev` | WA-6: ffmpeg audio conversion, server-side voice provider behind `TextToSpeech`, OGG/Opus output | Read, Edit, Write, Bash | `api/_lib/audio/**`, `api/_lib/tts/**`, tests | Sends audio without the matching text reply |
| `safety-qa` | QA gate on every story: rules 1–10, parity, Hindi + English tests, risk check; writes the gate result into the story | Read, Grep, Glob, Bash (tests), Edit (tests + story QA section only) | tests, story "QA gate" section | Edits app code to make a gate pass |

### Skills (knowledge + procedures the agents load) → `.claude/skills/<name>/SKILL.md`
| Skill | Contents | Used by |
|---|---|---|
| `whatsapp-platform` | Webhook payload shapes (Meta + Twilio), signature check, media download, message types, interactive limits, templates, 24-hour window, error codes. **Each fact carries a link to the official doc and a "last checked" date.** | wa-architect, wa-channel-dev |
| `channel-adapter` | How to add a channel: `ConversationService` ports, `Reply` → channel mapping rules (text always sent; audio optional; choices ≤ 3 → buttons, else list), emergency and refer handling | wa-architect, wa-channel-dev, core-porter |
| `parity-testing` | Running `utterances.ts` through each channel path and comparing `Reply` objects; how to add a scripted conversation | core-porter, safety-qa |
| `safety-gate` | The CLAUDE.md QA gate as a step-by-step checklist with commands; PASS/CONCERNS/FAIL criteria; the gate result format | safety-qa, orchestrator |
| `server-audio` | ffmpeg on Vercel (size limits, static binary), OGG/Opus ↔ WAV, voice provider options for Hindi, caching voice output by text hash | voice-dev |

### Handoff contract
Every step hands off **only through the story file**: acceptance criteria, risk note, tasks, dev notes, QA gate. Agents
start cold, so the story must be enough on its own: file paths, the commands to run, and which safety rules apply.

### Rollout of the agents themselves
- [ ] `safety-gate` skill, `safety-qa` agent and golden conversation tests: **built under the main plan** ([PLAN.md](PLAN.md), process track, before M2) and reused here.
- [ ] `parity-testing` skill: extend the golden conversation tests to compare web and WhatsApp paths (W2).
- [ ] Create the rest when W1 starts; try `/wa-orchestrate` on the W1 spike before trusting it with W2+.

---

## 5. Decisions
| # | Date | Decision | Why |
|---|---|---|---|
| WD-0 | 2026-12-12 | WhatsApp will be the **main patient channel**; the web app becomes the chemist console + fallback. Work starts after the web MVP; long-lead items (W0) may start earlier. | No install, no patient onboarding, voice notes already familiar to the target users; partly solves reminders with the app closed (G5). |

## 6. Open questions
- **WQ1** Does Meta's current WhatsApp Business policy allow DawaDost? (WA-1, blocks production.)
- **WQ2** Production provider: Meta Cloud API directly (no markup) or a Twilio WhatsApp sender (one vendor)? Spike uses the Twilio sandbox either way.
- **WQ3** Server-side voice: which provider for natural Hindi (Google, Azure, an Indian-language specialist)? Cost and data-retention terms.
- **WQ4** Does the web app stay usable by patients, or is it limited to chemist/caregiver?
- **WQ5** Caregiver on WhatsApp too (reminder escalations, emergency alerts) instead of SMS? Avoids DLT registration for SMS (G11).

## 7. Changelog
- **2026-12-12:** `safety-gate`, `safety-qa` and golden tests moved to the main plan; `parity-testing` stays here (W2).
- **2026-12-12:** Plan created: target design, WA-1–WA-14, phases W0–W7, agents/skills/orchestrator, WD-0, WQ1–WQ5.
