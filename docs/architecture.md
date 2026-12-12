# DawaDost architecture

Written up from the code as of 2026-12-12 (commit `b1de1fc`). Gaps and plans live in [PLAN.md](PLAN.md); this file
describes what exists.

## Overview
```
Browser (React SPA, all state on device)                 Vercel functions (/api, hold the keys)
┌──────────────────────────────────────────────┐        ┌────────────────────────────────┐
│ screens/  PatientHome · Chemist · History     │        │ config.ts    provider status   │
│ components/ MicButton · ReplyBubble · …       │        │ transcribe.ts  → Wispr Flow    │
│ store/ (Zustand → IndexedDB)                  │  HTTP  │ warmup.ts      → Wispr warmup  │
│   conversation · chemist · scheduler ·        │◄──────►│ llm.ts  interpret/extract/     │
│   emergency                                   │        │         merge/explain          │
│ conversation/ pipeline · stateMachine ·       │        │   → Anthropic / OpenAI / Gemini│
│   replyBuilder · emergency · lang · mock      │        │ sms.ts         → Twilio        │
│ domain/ chemist · schedule · time · seed      │        └────────────────────────────────┘
│ providers/ stt · llm · tts(webSpeech) · sms   │
│ audio/ recorder · toWav                       │
└──────────────────────────────────────────────┘
```
There's no server database: patients, medicines, dose logs and history are saved to IndexedDB in one browser (gap G1).

## Modules
| Folder | What it does | Rules |
|---|---|---|
| `shared/` | Domain types + Zod schemas, used by browser and API | Single source of truth for shapes |
| `src/conversation/` | **Pure logic.** `pipeline.ts` runs the steps: emergency → unverified → interpret → state machine → reply. `replyBuilder.ts` templates (hi/en). `stateMachine.ts` phases. `mockInterpret.ts` rule-based interpreter (also the fallback). `normalize.ts`/`lang.ts` text and language detection. | No React, no I/O; fully unit-testable |
| `src/domain/` | Chemist flow helpers (extraction → card, diff, verify), dose schedule, IST time, seed data | Pure |
| `src/store/` | Zustand store saved to IndexedDB; orchestrates I/O (`conversation.ts` handles a transcript → speaks → runs side effects; `scheduler.ts` reminders; `emergency.ts` panel + caregiver SMS; `chemist.ts` extraction/voice note) | Only layer that calls providers |
| `src/providers/` | Interfaces (`SpeechToText`, `Llm`, `TextToSpeech`, `Sms`) + implementations; `index.ts` picks real vs mock and falls back on failure | Screens never call vendors directly |
| `src/audio/` | MediaRecorder + analyser (waveform); convert to 16 kHz mono WAV for Wispr | |
| `src/screens/`, `src/components/` | UI | |
| `api/` | Vercel Node functions; check the request with Zod, call the vendor, never return the key | `_lib/env.ts` decides which providers are live |

## Data model (`shared/types.ts`)
- **Medicine**: name, strength, dose, `times` (morning…night) → `schedule` (HH:MM), food, purpose, nicknames, appearance
  (tablet/strip), photo/recording blob keys, `status: unverified|verified`, `verifiedBy {role, name, at}`, `needsReview[]`.
- **Patient**: name, age, language, caregiver and chemist contacts.
- **DoseEvent** (computed each day from medicines + **DoseLogEntry** map): upcoming/due/taken/snoozed/unconfirmed/finished.
- **ConvState**: phase (idle / awaiting_confirmation / awaiting_choice / answered), candidates, failures, sticky language.
- **Interpretation** (LLM output): intent (14 values), language, candidateMedicineIds, matchedOn, optionIndex, timeOfDay.

## Key flows
1. **Patient voice Q&A**: `MicButton` → `audio/recorder` → `store/conversation.handleAudio` → `providers.stt()` →
   `handleTranscript` → `conversation/pipeline.runPipeline` → `applyResult` → reply card + `tts.speak` → side effects.
2. **Chemist onboarding**: photo → `store/chemist.extractFromImage` → `/api/llm extract` → Unverified cards →
   voice note → `/api/llm merge` → `domain/chemist` diff → accept fields one by one → `verifyCard`.
3. **Reminders**: `store/scheduler.checkReminders` on the demo clock → reminder card + speech → taken / snooze / finished
   (refill SMS). Runs only while the app is open (G5).
4. **Emergency**: phrase match → `store/emergency` panel → Call 108 button; caregiver SMS on yes / unclear / 10 s of silence.

## Providers and fallback
| | Live when | Failure behaviour (today) |
|---|---|---|
| STT | `STT_PROVIDER=wispr` + `WISPR_API_KEY` | Falls back to mock (⚠ G3/G4) and shows "Offline mode" |
| LLM | `LLM_PROVIDER` + matching key | Each call falls back to the rule-based mock and shows "Offline mode" |
| TTS | always browser `speechSynthesis` | Timer so it never hangs; no missing-voice warning (G6) |
| SMS | `SMS_PROVIDER=twilio` + SID/token/from | Logged in the demo SMS panel either way |

## Testing
Vitest (node environment): `src/conversation/pipeline.test.ts` (interpreter, state machine, replies), `src/domain/chemist.test.ts`,
`src/audio/toWav.test.ts`, `test/api.test.ts` (request guards). No browser or end-to-end tests yet (G13).

## Deployment
Vercel: Vite builds `dist/` (single-page app rewrite in `vercel.json`); each `api/*.ts` becomes a function. In local dev,
`vite.config.ts` serves `/api/*` through a middleware that loads the same modules.
