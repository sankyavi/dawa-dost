# DawaDost: agent rules

A voice-first medicine companion. Patients ask about their medicines by voice (Hindi, Hinglish, English) and hear
answers built **only from records a chemist, doctor or caregiver has verified**. A wrong answer here is a patient-safety
bug, not a cosmetic one.

Read before working: [docs/architecture.md](docs/architecture.md) (module map) · [docs/PLAN.md](docs/PLAN.md) (web MVP: gaps G*,
milestones M*, decisions D*) · [docs/PLAN-whatsapp.md](docs/PLAN-whatsapp.md) (future main channel: WA-*, W*, WD*).
Keep the matching plan updated when a gap, decision or milestone item changes; WhatsApp items go only in PLAN-whatsapp.md.

## Safety rules (never break these)
1. **The LLM never writes dose, timing, strength or food text for patients.** Those sentences come only from templates in
   `src/conversation/replyBuilder.ts`, filled from record fields. The LLM only classifies, matches, extracts and summarises.
2. **Only `status: 'verified'` medicines** reach the interpreter, the reply builder, explanations and the reminder scheduler.
3. **The emergency check (`src/conversation/emergency.ts`) runs before any LLM call** and can't be skipped by any flag.
4. **Never identify a medicine by colour or shape alone.** Appearance-only matches must ask the patient to confirm or choose.
5. **LLM free text shown to patients** (simple explanation) is rejected if it contains any digit (Latin or Devanagari) or runs
   past 300 characters (`api/llm.ts`), and the template dose line is always added after it.
6. **Side effects, missed doses, stopping or changing a medicine** → refer to the doctor or chemist (+ Call chemist). Never advise.
7. **Extraction fields the model couldn't read** (`needsReview`) block verification until a human clears them.
8. **Never auto-dial.** Emergency shows a Call 108 button; SMS only goes to the configured caregiver or chemist numbers.
9. **Mock or demo data must never stand in for real input outside demo mode.** A failed real STT/LLM call returns
   "didn't catch that" or an error, not demo text (see G3, G4).
10. **API keys stay in `/api`** (server). Nothing in `src/` reads a key.

## Working rules (lighter BMAD, decision D3)
- **Small work** (M0/M1, fixes): work straight from the checklist in PLAN.md.
- **From M2 on:** one story file per piece of work in `docs/stories/` (use `docs/stories/_template.md`), with acceptance
  criteria, written before the code.
- **QA gate:** any change to `src/conversation/pipeline.ts`, `replyBuilder.ts`, `emergency.ts`, `stateMachine.ts`,
  `src/domain/chemist.ts`, or extraction/explain in `api/llm.ts` or `api/_lib/llm/prompts.ts` needs, in the story or PR:
  - a short risk note (what could go wrong for a patient);
  - tests for the safety rules it touches;
  - a check that every safety rule above still holds.
- Keep dose and timing templates in Hindi **and** English in step; add tests for both.

## Commands
```bash
npm run dev        # http://localhost:5173, mock mode; also serves /api/* from .env
npm test           # Vitest
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build
```
Done means: `npm run typecheck` and `npm test` pass, and the relevant PLAN.md items are updated.

## Conventions
- TypeScript strict; shared types in `shared/types.ts`, Zod schemas in `shared/schemas.ts` (used by both sides).
- Providers sit behind the interfaces in `src/providers/interfaces.ts`; add a provider there, never call a vendor from screens.
- Time is IST, driven by the demo clock (`demoNow()`); don't use `Date.now()` for dose logic.
- Never commit `.env`. Real providers turn on only when the env var **and** key are set (`api/_lib/env.ts`).
