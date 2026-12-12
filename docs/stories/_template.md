# Story <M#.n>: <title>

**Status:** Draft | Approved | In progress | Review | Done
**Gaps:** G#  ·  **Milestone:** M#  ·  **Safety code touched:** yes / no

## Why
<One or two sentences: the user or safety problem this solves.>

## Acceptance criteria
1. Given …, when …, then …
2. …

## Risk note (required if safety code is touched; see CLAUDE.md "QA gate")
- What could go wrong for a patient:
- Safety rules affected (CLAUDE.md #):
- How tests cover it:

## Tasks
- [ ] …
- [ ] Tests (Hindi + English where replies change)
- [ ] Update docs/PLAN.md (gap status, checklist, changelog)

## Dev notes
<Files, decisions and anything found along the way.>

## QA gate
**Result:** PASS | CONCERNS | FAIL  ·  **Reviewed:** <date>
- Safety rules 1–10 still hold: yes / no (which)
- `npm run typecheck && npm test`: pass / fail
