// idle → awaiting_confirmation → awaiting_choice → answered
import { courseFinished } from '../domain/schedule'
import type { ConvState, DoseEvent, Intent, Interpretation, Meal, Medicine, TimeOfDay } from '../../shared/types'
import { hhmm } from '../domain/time'
import type { TemplateLang } from './lang'
import { R } from './replyBuilder'
import type { Effect, Reply, ReplyButton } from './types'

export interface StepContext {
  medicines: Medicine[] // VERIFIED ONLY
  doses: DoseEvent[] // today's doses (verified), demo clock applied
  lang: TemplateLang
  /** Meals logged today (epoch ms) and the demo clock; without them no meal questions are asked. */
  meals?: Partial<Record<Meal, number>>
  now?: number
}

export interface StepResult {
  state: ConvState
  reply: Reply
  effects: Effect[]
}

const ANSWER_BUTTONS: ReplyButton[] = ['play_recording', 'simple_explanation']
const QUESTION_INTENTS: Intent[] = ['dose_timing', 'purpose', 'replay_recording', 'simple_explanation', 'mark_taken', 'finished']

const OPEN: DoseEvent['status'][] = ['due', 'upcoming', 'snoozed', 'unconfirmed']
const SLOT_MEAL: Record<TimeOfDay, Meal> = { morning: 'breakfast', afternoon: 'lunch', evening: 'dinner', night: 'dinner' }
const MEAL_SLOTS: Record<Meal, TimeOfDay[]> = { breakfast: ['morning'], lunch: ['afternoon'], dinner: ['evening', 'night'] }

/** Which meal "khana kha liya" means, from the clock (IST). */
export function mealAt(now: number): Meal {
  const t = hhmm(now)
  return t < '11:00' ? 'breakfast' : t < '16:30' ? 'lunch' : 'dinner'
}

const idle = (lang: TemplateLang, failures = 0): ConvState => ({ phase: 'idle', candidates: [], failures, lang })

function reply(kind: Reply['kind'], text: string, lang: TemplateLang, extra: Partial<Reply> = {}): Reply {
  return { kind, text, lang, medicineIds: [], buttons: [], ...extra }
}

/** Resolve a pending question once we know the medicine(s). */
export function answer(intent: Intent, ids: string[], ctx: StepContext, timeOfDay?: TimeOfDay): StepResult {
  const L = ctx.lang
  const meds = ids.map((id) => ctx.medicines.find((m) => m.id === id)).filter((m): m is Medicine => !!m)
  const m = meds[0]
  if (!m) return { state: idle(L), reply: reply('unclear', R.unclear(L), L), effects: [] }
  const answered: ConvState = { phase: 'answered', candidates: [], failures: 0, focusMedicineId: m.id, lang: L }
  const base = { medicineIds: [m.id], buttons: ANSWER_BUTTONS }
  switch (intent) {
    case 'purpose':
      return { state: answered, reply: reply('answer', R.purposeLine(m, L), L, base), effects: [] }
    case 'replay_recording':
      if (!m.recording && !m.recordingTranscript)
        return { state: answered, reply: reply('info', R.noRecording(m, L), L, base), effects: [] }
      return {
        state: answered,
        reply: reply('answer', R.replayIntro(m, L), L, base),
        effects: [{ type: 'play_recording', medicineId: m.id }],
      }
    case 'simple_explanation':
      return {
        state: answered,
        reply: reply('answer', R.doseLine(m, L), L, { ...base, doseFacts: true }),
        effects: [{ type: 'simple_explanation', medicineId: m.id }],
      }
    case 'mark_taken':
      return {
        state: { ...answered, focusMedicineId: undefined },
        reply: reply('answer', R.takenDone(meds, L), L, { medicineIds: meds.map((x) => x.id) }),
        effects: [{ type: 'mark_taken', medicineIds: meds.map((x) => x.id), timeOfDay }],
      }
    case 'finished':
      return {
        state: answered,
        reply: reply('answer', R.refillSent(m, L), L, { medicineIds: [m.id] }),
        effects: [{ type: 'refill', medicineId: m.id }],
      }
    case 'dose_timing':
    default: {
      // A finished course: say so and refer, rather than read out times that no longer apply.
      if (ctx.now !== undefined && courseFinished(m, ctx.now))
        return { state: idle(L), reply: reply('refer', R.courseOver(m, L), L, { medicineIds: [m.id], buttons: ['call_chemist'] }), effects: [] }
      const meal = mealToAskAbout(m, ctx)
      if (meal)
        return {
          state: { phase: 'awaiting_confirmation', pendingIntent: 'meal_done', meal, candidates: [m.id], failures: 0, focusMedicineId: m.id, lang: L },
          reply: reply('answer', `${R.doseLine(m, L)} ${R.askMealDone(meal, L)}`, L, { ...base, yesNo: true, doseFacts: true }),
          effects: [],
        }
      return { state: answered, reply: reply('answer', R.doseLine(m, L), L, { ...base, doseFacts: true }), effects: [] }
    }
  }
}

/** An after-food dose due now (or within the hour) whose meal isn't logged yet: ask about the meal. */
function mealToAskAbout(m: Medicine, ctx: StepContext): Meal | undefined {
  if (!ctx.meals || ctx.now === undefined || (m.food !== 'after' && m.food !== 'with')) return undefined
  const now = ctx.now
  const d = ctx.doses.find(
    (x) => x.medicineId === m.id && (['due', 'snoozed', 'unconfirmed'].includes(x.status) || (x.status === 'upcoming' && x.scheduledAt - now <= 60 * 60_000)),
  )
  const meal = d && SLOT_MEAL[d.slot]
  if (!meal) return undefined
  return ctx.meals[meal] ? undefined : meal
}

/** She ate: log it, then offer the after-food medicines of that meal that are still open. Never marks a dose. */
function mealDone(meal: Meal, ctx: StepContext): StepResult {
  const L = ctx.lang
  const effects = [{ type: 'meal' as const, meal }]
  const ids = [
    ...new Set(
      ctx.doses
        .filter((d) => OPEN.includes(d.status) && MEAL_SLOTS[meal].includes(d.slot))
        .map((d) => d.medicineId),
    ),
  ].filter((id) => ['after', 'with'].includes(ctx.medicines.find((x) => x.id === id)?.food ?? ''))
  const meds = ids.map((id) => ctx.medicines.find((x) => x.id === id)!)
  if (!meds.length) return { state: idle(L), reply: reply('info', R.mealNoted(meal, L), L), effects }
  return {
    state: { phase: 'awaiting_confirmation', pendingIntent: 'mark_taken', candidates: ids, failures: 0, lang: L },
    reply: reply('answer', R.mealThenTake(meds, L), L, { medicineIds: ids }),
    effects,
  }
}

function askChoice(intent: Intent, ids: string[], ctx: StepContext, byLookOnly: boolean, timeOfDay?: TimeOfDay): StepResult {
  const L = ctx.lang
  const meds = ids.map((id) => ctx.medicines.find((m) => m.id === id)).filter((m): m is Medicine => !!m)
  const state: ConvState = { phase: 'awaiting_choice', pendingIntent: intent, candidates: meds.map((m) => m.id), failures: 0, timeOfDay, lang: L }
  const text = meds.length === 1 && byLookOnly ? R.chooseSingleByLook(meds[0]!, L) : R.chooseAmong(meds, L)
  return {
    state,
    reply: reply('choose', text, L, { medicineIds: state.candidates, choices: state.candidates, yesNo: meds.length === 1 }),
    effects: [],
  }
}

function askWhich(intent: Intent, ctx: StepContext): StepResult {
  const L = ctx.lang
  const ids = ctx.medicines.map((m) => m.id)
  return {
    state: { phase: 'awaiting_choice', pendingIntent: intent, candidates: ids, failures: 0, lang: L },
    reply: reply('choose', R.askWhich(L, intent === 'replay_recording'), L, { medicineIds: ids, choices: ids }),
    effects: [],
  }
}

function handleQuestion(it: Interpretation, ctx: StepContext): StepResult {
  const L = ctx.lang
  const intent = it.intent
  let ids = it.candidateMedicineIds.filter((id) => ctx.medicines.some((m) => m.id === id))
  const byLookOnly = it.matchedOn.length > 0 && it.matchedOn.every((o) => o === 'appearance')

  if (intent === 'mark_taken' && ids.length === 0) {
    if (it.timeOfDay) {
      ids = ctx.medicines.filter((m) => m.times.includes(it.timeOfDay!)).map((m) => m.id)
    } else {
      const open = ctx.doses.filter((d) => d.status === 'due' || d.status === 'unconfirmed' || d.status === 'snoozed')
      ids = [...new Set(open.map((d) => d.medicineId))]
    }
    if (ids.length === 0) return askWhich(intent, ctx)
    const meds = ids.map((id) => ctx.medicines.find((m) => m.id === id)!).filter(Boolean)
    return {
      state: { phase: 'awaiting_confirmation', pendingIntent: intent, candidates: ids, failures: 0, timeOfDay: it.timeOfDay, lang: L },
      reply: reply('confirm', R.confirmTaken(meds, L, it.timeOfDay), L, { medicineIds: ids, yesNo: true }),
      effects: [],
    }
  }

  if (ids.length === 0) return askWhich(intent, ctx)
  // Never identify by colour/shape alone — always clarify, even with one candidate.
  if (byLookOnly) return askChoice(intent, ids, ctx, true, it.timeOfDay)
  if (ids.length > 1 && intent !== 'mark_taken') return askChoice(intent, ids, ctx, false, it.timeOfDay)

  const meds = ids.map((id) => ctx.medicines.find((m) => m.id === id)!).filter(Boolean)
  const text =
    intent === 'mark_taken' ? R.confirmTaken(meds, L, it.timeOfDay) : intent === 'finished' ? R.confirmFinished(meds[0]!, L) : R.confirm(meds[0]!, L)
  return {
    state: { phase: 'awaiting_confirmation', pendingIntent: intent, candidates: ids, failures: 0, timeOfDay: it.timeOfDay, lang: L },
    reply: reply('confirm', text, L, { medicineIds: ids, yesNo: true }),
    effects: [],
  }
}

function failure(state: ConvState, ctx: StepContext): StepResult {
  const L = ctx.lang
  const failures = state.failures + 1
  if (failures >= 2) {
    const ids = ctx.medicines.map((m) => m.id)
    return {
      state: { phase: 'awaiting_choice', pendingIntent: 'dose_timing', candidates: ids, failures, lang: L },
      reply: reply('unclear', R.fallback(L), L, { medicineIds: ids, choices: ids, showFallback: true }),
      effects: [],
    }
  }
  return { state: { ...state, failures, lang: L }, reply: reply('unclear', R.unclear(L), L), effects: [] }
}

export function step(state: ConvState, it: Interpretation, ctx: StepContext): StepResult {
  const L = ctx.lang
  switch (it.intent) {
    case 'emergency':
      return { state: idle(L), reply: reply('emergency', R.emergencyQuestion(L), L), effects: [{ type: 'emergency' }] }
    case 'out_of_scope':
      return { state: idle(L), reply: reply('refer', R.refer(L), L, { buttons: ['call_chemist'] }), effects: [] }
    case 'alcohol': {
      // G11: only the chemist's own warnings, then refer. No effects: the family is never texted (K6).
      const warned = ctx.medicines.filter((m) => m.status === 'verified' && m.warnings?.includes('no_alcohol'))
      return {
        state: idle(L),
        reply: reply('refer', R.alcohol(warned, L), L, { buttons: ['call_chemist'], medicineIds: warned.map((m) => m.id) }),
        effects: [],
      }
    }
    case 'what_now':
      return {
        state: { phase: 'answered', candidates: [], failures: 0, lang: L },
        reply: reply('answer', R.whatNow(ctx.doses, ctx.medicines, L), L, {
          medicineIds: [...new Set(ctx.doses.filter((d) => d.status === 'due' || d.status === 'snoozed').map((d) => d.medicineId))],
        }),
        effects: [],
      }
    case 'snooze':
      return { state: idle(L), reply: reply('info', R.okay(L), L), effects: [] }
    case 'meal_done':
      return mealDone(it.meal ?? mealAt(ctx.now ?? Date.now()), ctx)
    case 'ate_unclear':
      return {
        state: { phase: 'awaiting_choice', pendingIntent: 'ate_unclear', candidates: [], failures: 0, lang: L },
        reply: reply('choose', R.askAteWhat(L), L),
        effects: [],
      }
  }

  if (state.phase === 'awaiting_confirmation' && state.pendingIntent === 'meal_done') {
    if (it.intent === 'yes') return mealDone(state.meal ?? mealAt(ctx.now ?? Date.now()), ctx)
    if (it.intent === 'no') return { state: idle(L), reply: reply('info', R.okay(L), L), effects: [] }
  }
  // "Le li" right after being told which medicine to take: those are the ones.
  if (state.phase === 'awaiting_confirmation' && state.pendingIntent === 'mark_taken' && it.intent === 'mark_taken') {
    const named = it.candidateMedicineIds.filter((id) => state.candidates.includes(id))
    if (it.candidateMedicineIds.length === 0 || named.length) return answer('mark_taken', named.length ? named : state.candidates, ctx, state.timeOfDay)
  }
  if (state.phase === 'awaiting_confirmation' && state.pendingIntent) {
    if (it.intent === 'yes') return answer(state.pendingIntent, state.candidates, ctx, state.timeOfDay)
    if (it.intent === 'no') {
      if (state.pendingIntent === 'mark_taken' || state.pendingIntent === 'finished')
        return { state: idle(L), reply: reply('info', R.okay(L), L), effects: [] }
      return askWhich(state.pendingIntent, ctx)
    }
  }

  if (state.phase === 'awaiting_choice' && state.pendingIntent) {
    const pending = state.pendingIntent
    if (it.intent === 'choose_option' && it.optionIndex !== undefined) {
      const id = state.candidates[it.optionIndex]
      if (id) return answer(pending, [id], ctx, state.timeOfDay)
    }
    if (it.intent === 'yes' && state.candidates.length === 1) return answer(pending, state.candidates, ctx, state.timeOfDay)
    if (it.intent === 'no') return { state: idle(L), reply: reply('info', R.okayAsk(L), L), effects: [] }
    const resolving = it.intent === 'choose_option' || it.intent === pending
    const inSet = it.candidateMedicineIds.filter((id) => state.candidates.includes(id))
    const byLookOnly = it.matchedOn.length > 0 && it.matchedOn.every((o) => o === 'appearance')
    if (resolving && inSet.length === 1 && !byLookOnly) return answer(pending, inSet, ctx, state.timeOfDay)
    if (resolving && inSet.length > 1) return askChoice(pending, inSet, ctx, byLookOnly, state.timeOfDay)
  }

  if (QUESTION_INTENTS.includes(it.intent)) return handleQuestion(it, ctx)

  if (it.intent === 'yes') return { state: idle(L), reply: reply('info', R.okayAsk(L), L), effects: [] }
  if (it.intent === 'no') return { state: idle(L), reply: reply('info', R.okay(L), L), effects: [] }

  // unclear, or a choice with nothing to choose from
  return failure(state, ctx)
}

/** Patient tapped a medicine photo (explicit choice: photo + name on screen). */
export function chooseByTap(state: ConvState, medicineId: string, ctx: StepContext): StepResult {
  const intent = state.phase === 'awaiting_choice' && state.pendingIntent ? state.pendingIntent : 'dose_timing'
  return answer(intent, [medicineId], ctx, state.timeOfDay)
}
