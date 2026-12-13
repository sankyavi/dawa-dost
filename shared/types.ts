// Shared domain types — used by the browser app and the /api functions.

export type Lang = 'hi' | 'en' | 'kn' | 'ta' | 'te'
export const LANGS: Lang[] = ['hi', 'en', 'kn', 'ta', 'te']
export type VerifierRole = 'doctor' | 'chemist' | 'caregiver'
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night'
export type Food = 'before' | 'after' | 'with' | 'any'
export type Meal = 'breakfast' | 'lunch' | 'dinner'

export interface Medicine {
  id: string
  name: string // "Metformin"
  strength: string // "500mg"
  dose: string // "1 tablet"
  times: TimeOfDay[]
  schedule: string[] // "08:30", "20:30" — derived from times
  food: Food
  durationDays?: number
  purpose: string // "sugar"
  nicknames: string[]
  appearance: { tablet: string; strip: string }
  photo?: string // URL (/demo/...) or blob key
  recording?: string // blob key — chemist's original voice note
  recordingTranscript?: string
  recordingIsSample?: boolean // seeded: TTS of transcript, labelled "sample recording"
  status: 'unverified' | 'verified'
  verifiedBy?: { role: VerifierRole; name: string; at: string }
  /** Fields extraction could not read confidently. Card can't be verified until cleared. */
  needsReview?: ReviewableField[]
}

export type ReviewableField = 'name' | 'strength' | 'dose' | 'times' | 'food' | 'durationDays' | 'purpose'

export type ExtractedMedicine = Pick<Medicine, 'name' | 'strength' | 'dose' | 'times' | 'food' | 'purpose'> & {
  durationDays?: number
  needsReview: ReviewableField[]
}

export interface Contact {
  name: string
  phone: string
}

/** The patient's day, set by the family: "HH:MM" in IST. Meal-linked reminder times come from it. */
export interface Routine {
  breakfast: string
  lunch: string
  dinner: string
  sleep: string
}

export interface Patient {
  id: string
  name: string
  age: number
  language: Lang
  caregiver: Contact & { relation: string }
  chemist: Contact
  /** Missing on data saved before family setup existed. */
  routine?: Routine
}

export type DoseStatus = 'upcoming' | 'due' | 'taken' | 'snoozed' | 'unconfirmed' | 'finished'

export interface DoseLogEntry {
  status: 'taken' | 'snoozed' | 'finished'
  at: number
  snoozedUntil?: number
}

export interface DoseEvent {
  key: string // `${medicineId}@${YYYY-MM-DD}T${HH:MM}`
  medicineId: string
  scheduledAt: number // epoch ms
  time: string // "08:30"
  status: DoseStatus
  confirmedAt?: number
  snoozedUntil?: number
}

export interface Turn {
  at: number
  speaker: 'patient' | 'dawadost'
  text: string
  rawTranscript?: string
  lang: Lang
  via?: 'voice' | 'text' | 'tap'
}

export type Intent =
  | 'dose_timing'
  | 'what_now'
  | 'purpose'
  | 'replay_recording'
  | 'simple_explanation'
  | 'mark_taken'
  | 'snooze'
  | 'finished'
  | 'yes'
  | 'no'
  | 'choose_option'
  | 'out_of_scope'
  | 'emergency'
  | 'meal_done' // "nashta kar liya": a meal, never a dose
  | 'ate_unclear' // "maine kha liya" alone: food or medicine?
  | 'unclear'

export type MatchedOn = 'name' | 'nickname' | 'purpose' | 'appearance'

export interface Interpretation {
  intent: Intent
  language: Lang | 'unknown'
  languageConfidence: number
  candidateMedicineIds: string[]
  matchedOn: MatchedOn[]
  optionIndex?: number
  /** Extension: "subah ki dawa" → morning. Used by mark_taken. */
  timeOfDay?: TimeOfDay
  /** meal_done: which meal, if said (else inferred from the clock). */
  meal?: Meal
}

export type ConvPhase = 'idle' | 'awaiting_confirmation' | 'awaiting_choice' | 'answered'

export interface ConvState {
  phase: ConvPhase
  pendingIntent?: Intent
  candidates: string[]
  timeOfDay?: TimeOfDay
  focusMedicineId?: string
  /** Meal being asked about ("नाश्ता हो गया?"). */
  meal?: Meal
  failures: number
  /** Language of the ongoing conversation; short replies ("yes", "pehli") keep it. */
  lang?: 'hi' | 'en'
}

export interface InterpretInput {
  transcript: string
  detectedLanguage?: string
  medicines: Medicine[] // verified only
  nowIso: string // demo clock, IST
  state: ConvState
}

export interface SmsMessage {
  id: string
  at: number
  to: string
  toLabel: string
  body: string
  provider: 'mock' | 'twilio'
  status: 'sent' | 'failed'
  error?: string
}

export interface ProviderConfig {
  stt: 'mock' | 'sarvam'
  sttMaxSeconds?: number // longest audio one transcription request may carry
  llm: 'mock' | 'anthropic' | 'openai' | 'gemini'
  sms: 'mock' | 'twilio'
  caregiverPhone?: string
  chemistPhone?: string
}
