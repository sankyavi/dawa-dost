// Prompts + LLM-facing output schemas shared by every provider adapter.
// The LLM only classifies, extracts and summarises. It NEVER writes dose or timing text for patients:
// the browser composes those from verified records with fixed templates.
import { z } from 'zod/v4'
import type { Medicine } from '../../../shared/types.js'

const TIME = z.enum(['morning', 'afternoon', 'evening', 'night'])
const FOOD = z.enum(['before', 'after', 'with', 'any'])

// Nullable + required (instead of optional) keeps the JSON schema simple for every provider.
export const InterpretOut = z.object({
  intent: z.enum([
    'dose_timing', 'what_now', 'purpose', 'replay_recording', 'simple_explanation', 'mark_taken', 'snooze',
    'finished', 'yes', 'no', 'choose_option', 'out_of_scope', 'emergency', 'meal_done', 'ate_unclear', 'alcohol', 'unclear',
  ]),
  language: z.enum(['hi', 'en', 'kn', 'ta', 'te', 'unknown']),
  languageConfidence: z.number(),
  candidateMedicineIds: z.array(z.string()),
  matchedOn: z.array(z.enum(['name', 'nickname', 'purpose', 'appearance'])),
  optionIndex: z.number().int().nullable(),
  timeOfDay: TIME.nullable(),
  meal: z.enum(['breakfast', 'lunch', 'dinner']).nullable(),
})
export type InterpretOut = z.infer<typeof InterpretOut>

export const ExtractOut = z.object({
  medicines: z.array(
    z.object({
      name: z.string(),
      strength: z.string(),
      dose: z.string(),
      times: z.array(TIME),
      food: FOOD,
      purpose: z.string(),
      durationDays: z.number().int().nullable(),
      needsReview: z.array(z.enum(['name', 'strength', 'dose', 'times', 'food', 'durationDays', 'purpose'])),
    }),
  ),
})

export const MergeOut = z.object({
  strength: z.string().nullable(),
  dose: z.string().nullable(),
  times: z.array(TIME).nullable(),
  food: FOOD.nullable(),
  purpose: z.string().nullable(),
  durationDays: z.number().int().nullable(),
  nicknames: z.array(z.string()).nullable(),
  tablet: z.string().nullable(),
  strip: z.string().nullable(),
  clockTimes: z.array(z.object({ slot: TIME, time: z.string() })).nullable(),
  mealGapMin: z.number().int().nullable(),
  separateFrom: z.array(z.object({ name: z.string(), hours: z.number() })).nullable(),
  warnings: z.array(z.enum(['no_alcohol', 'complete_course'])).nullable(),
})

export const ExplainOut = z.object({ text: z.string() })

const SLOTS = 'Time slots: morning (breakfast), afternoon (lunch), evening (with or after dinner), night (bedtime). Clock times come from the patient\'s routine, not from you.'

export const INTERPRET_SYSTEM = `You classify what an elderly patient in India said to a medicine helper app, and match it to their VERIFIED medicines.
You only classify and match. You never write answers, doses or times.

The transcript comes from speech-to-text and may be Hindi (Devanagari or romanised Hinglish), English, Kannada, Tamil or Telugu, with recognition errors. Patients describe medicines by name, nickname ("sugar wali goli"), purpose ("BP ki dawa") or appearance ("red strip wali").

Intents:
- dose_timing: when / how much / how to take a medicine.
- what_now: which medicine is due now or next, with no particular medicine named.
- purpose: what a medicine is for.
- replay_recording: wants to hear the chemist's explanation again.
- simple_explanation: wants it explained in simple words.
- mark_taken: says they took a medicine or dose ("le li", "kha li", "taken"). Set timeOfDay if they say which dose (subah = morning, dopahar = afternoon, shaam = evening, raat = night).
- meal_done: they ate a meal, not a medicine ("nashta kar liya", "khana kha liya", "lunch ho gaya"). Set meal (nashta = breakfast, dopahar ka khana / lunch = lunch, raat ka khana / dinner = dinner), else null. Never mark_taken for food.
- ate_unclear: "kha liya" / "kha li" with no food or medicine named, so it could be either.
- snooze: later / not now. finished: the medicine ran out (khatam).
- yes / no: short confirmations ("haan", "ji", "nahi").
- choose_option: picking one of the options just shown. Ordinals ("pehli", "first") set optionIndex (0-based). Describing one of the shown medicines also counts: put its id in candidateMedicineIds.
- alcohol: asks about drinking alcohol (sharab, daru, beer, wine, whisky, a peg, a drink) with or around their medicines. Not tea, milk or water.
- out_of_scope: side effects, missed doses, new symptoms, stopping or changing a medicine or dose, substitutes, pregnancy, any question that gives their own reading or test value ("sugar 250 hai, kitni goli?", BP 160/100), any other medical advice.
- emergency: chest pain, breathlessness, dizziness happening now, fainting, overdose or double dose, thoughts of self-harm or not wanting to live, or any other sign of danger. A question whether a medicine causes dizziness ("isse chakkar aata hai kya?") is out_of_scope, not emergency.
- unclear: noise, gibberish, or anything else.

Matching rules:
- candidateMedicineIds may contain only ids from the medicines list. If nothing in the list matches, return [] (never guess).
- matchedOn lists every cue type that matched: name, nickname, purpose, appearance (colour, shape, strip).
- If colour, shape or strip is the ONLY cue, matchedOn must be exactly ["appearance"] and candidates are every medicine with that look.
- If several cues are given ("red strip wali sugar ki goli"), keep only medicines matching all of them.
- When phase is awaiting_confirmation, "haan"/"yes" is yes and "nahi"/"no" is no. When phase is awaiting_choice, prefer choose_option.
- optionIndex, timeOfDay and meal are null unless they apply.

language: the language the patient spoke (romanised Hindi/Hinglish counts as "hi"). languageConfidence: 0 to 1.`

export function interpretUserContent(input: {
  transcript: string
  detectedLanguage?: string
  medicines: Medicine[]
  nowIso: string
  state: { phase: string; pendingIntent?: string; candidates: string[] }
}): string {
  return JSON.stringify({
    transcript: input.transcript,
    sttDetectedLanguage: input.detectedLanguage ?? null,
    now: input.nowIso,
    conversation: { phase: input.state.phase, pendingIntent: input.state.pendingIntent ?? null, shownOptionsInOrder: input.state.candidates },
    medicines: input.medicines.map((m) => ({
      id: m.id, name: m.name, strength: m.strength, purpose: m.purpose, nicknames: m.nicknames, appearance: m.appearance, times: m.times,
    })),
  })
}

export const EXTRACT_SYSTEM = `You read a photo of a handwritten Indian prescription for a chemist, who will check every field before anything reaches the patient.
Return every medicine prescribed. Ignore the doctor's name, diagnosis, advice and test lines.
- name: as written, in Latin script, without "Tab"/"Cap". strength: e.g. "500mg". dose: e.g. "1 tablet", "half tablet", "2 capsules".
- times: Indian frequency notation is morning-afternoon-night ("1-0-1"). First position = morning; second = afternoon; third = evening if it is to be taken with or after dinner, otherwise night. "OD" = morning, "BD" = morning + evening, "HS" = night. ${SLOTS}
- food: before (incl. empty stomach / "AC"), after ("PC"), with, or any if not stated.
- purpose: the common, plain purpose of the medicine in a few English words (e.g. "sugar", "blood pressure", "cholesterol", "acidity"). If unsure, put your best short guess and add "purpose" to needsReview.
- durationDays: from "x 30 days", "1 month" = 30; null if not written.
- needsReview: every field you could not read with certainty (smudged, ambiguous, cut off). Never silently guess a dose or timing: give your best reading and flag it.
If the image is not a prescription, return an empty medicines list.`

export const MERGE_SYSTEM = `A chemist recorded a voice note about ONE medicine for a patient (transcript in Hindi, Hinglish or English). Fill only fields the chemist clearly stated; set every other field to null. Never infer.
- dose: e.g. "1 tablet". times: ${SLOTS} "raat khane ke baad" = evening; "sone se pehle" = night.
- food: before (khali pet / khane se pehle), after (khane ke baad), with, any (koi farak nahi).
- purpose: a few plain English words.
- nicknames: if the chemist mentions a nickname the patient uses ("gas wali", "BP wali"), return the existing nicknames plus the new one; else null.
- tablet / strip: colours and shape in plain English, e.g. tablet "yellow oval", strip "blue strip".
- clockTimes: only an exact clock time the chemist said, as 24-hour "HH:MM" with its slot ("subah saade chhe baje" = morning "06:30"). Else null.
- mealGapMin: for empty-stomach medicines, minutes between this tablet and the meal ("aadhe ghante baad nashta" = 30). Else null.
- separateFrom: only if the chemist says to keep this apart from another medicine in otherMedicines, with the hours ("calcium wali ke saath nahi, chaar ghante ka gap" = that medicine's exact name, 4). Use names from otherMedicines only. Else null.
- warnings: "no_alcohol" if the chemist says no alcohol (sharab/daru nahi); "complete_course" if they say to finish the course. Else null.`

export function mergeUserContent(card: Medicine, transcript: string, others: { name: string; purpose: string; nicknames: string[] }[] = []): string {
  return JSON.stringify({
    otherMedicines: others,
    currentCard: {
      name: card.name, strength: card.strength, dose: card.dose, times: card.times, food: card.food, purpose: card.purpose,
      durationDays: card.durationDays ?? null, nicknames: card.nicknames, appearance: card.appearance,
    },
    voiceNoteTranscript: transcript,
  })
}

export function explainSystem(lang: 'hi' | 'en'): string {
  const how =
    lang === 'hi'
      ? 'Write in simple Hindi using Devanagari script. Keep the medicine name in Latin script exactly as given.'
      : 'Write in simple English.'
  return `Explain to an elderly patient, in 1 or 2 short sentences (under 25 words), what their medicine is for, using ONLY the record's name and purpose. ${how}
Do not mention any dose, timing, number, side effect, warning, or advice to start, stop or change anything. No medical advice. Use no digits at all.`
}

export function explainUserContent(med: Medicine): string {
  return JSON.stringify({ name: med.name, purpose: med.purpose, nicknames: med.nicknames })
}
