# DawaDost — progress

## Done
- Phase 0: scaffold (Vite + React + TS strict + Tailwind v4), Vercel config, shared types + Zod schemas,
  provider interfaces, seed data + illustrated strip SVGs + fictional prescription image, IndexedDB store,
  demo clock, demo controls (tap logo 5× or open `/demo`).

- Phase 1: patient Q&A in mock mode — hold/tap mic + waveform, mock STT picker, rule-based `interpret`
  (Devanagari + romanised + English), state machine, template reply builder (hi Devanagari / en),
  browser TTS (rate 0.9), Start gate (iOS audio unlock), raw transcript, reply bubble with photos,
  Repeat / chemist recording / simple explanation, type-instead, history screen. Vitest: 22 tests.
- Phase 2: emergency panel (108, 10 s timer, caregiver SMS), out-of-scope + Call chemist, unverified refusal,
  2-failure tappable fallback, disclaimer (spoken once + always shown), SMS log panel.
- Phase 5 (early): demo-clock reminder scheduler, reminder card, le li / baad mein / khatam → refill SMS,
  unconfirmed after 30 demo-min.
- Code review against vercel-labs react-best-practices: index maps, narrower store subscriptions,
  derived state instead of syncing effect, hoisted logo SVG, lazy-loaded demo controls + history.

## Mocked
- Everything (STT, LLM, SMS) — real providers arrive in phase 3/5.

## Known issues
- Not yet deployed: needs `npx vercel login`.
- Not yet tested on real Android / iPhone devices.
- Chemist flow (phase 4) and real providers (phase 3) still to build.
