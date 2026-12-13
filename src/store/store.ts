import { create } from 'zustand'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import type {
  ConvState,
  DoseLogEntry,
  Meal,
  Medicine,
  Patient,
  ProviderConfig,
  SmsMessage,
  Turn,
} from '../../shared/types'
import type { Reply } from '../conversation/types'
import type { SttErrorKind } from '../providers/stt/errors'
import type { DraftCard } from '../domain/chemist'
import { SEED_PATIENT, seedMedicines } from '../domain/seed'
import { istAt, istParts } from '../domain/time'

export type Role = 'patient' | 'chemist'
export type PatientTab = 'home' | 'history'
export type ChemistTab = 'upload' | 'record'

export interface DemoSettings {
  offsetMs: number // demo clock = real clock + offset
  mockStt: boolean
  mockUtterance: string
  forceMockLlm: boolean
}

export type Draft = DraftCard

export interface ReminderState {
  doseKeys: string[]
  shownAt: number
}

export interface EmergencyState {
  transcript: string
  openedAt: number
  askedAt?: number
  alerted: boolean
  answer?: 'yes' | 'no' | 'unclear' | 'timeout'
}

interface Persisted {
  patient: Patient
  medicines: Medicine[]
  drafts: Draft[]
  doseLog: Record<string, DoseLogEntry>
  /** Meals she said she ate, by IST date: "2026-12-13" → { breakfast: epoch ms }. */
  meals: Record<string, Partial<Record<Meal, number>>>
  turns: Turn[]
  sms: SmsMessage[]
  demo: DemoSettings
  disclaimerSpoken: boolean
  remindedKeys: string[]
  textScale: TextScale
}

/** Text size: 0 = A, 1 = A+, 2 = A++ (scales the root font size; everything is in rem). */
export type TextScale = 0 | 1 | 2

export interface AppState extends Persisted {
  hydrated: boolean
  started: boolean // iOS audio unlock gate passed
  role: Role
  patientTab: PatientTab
  chemistTab: ChemistTab
  demoOpen: boolean
  config: ProviderConfig
  offline: boolean // the real LLM failed and we fell back to mock
  sttError?: SttErrorKind // last speech-to-text failure; cleared on the next success
  conv: ConvState
  lastTranscript?: { text: string; via: 'voice' | 'text' | 'tap'; provider?: string }
  lastReply?: Reply
  busy: boolean
  transcribing: boolean // speech-to-text in flight (part of busy)
  explanation?: { medicineId: string; text: string }
  reminder?: ReminderState
  emergency?: EmergencyState
  set: (p: Partial<AppState>) => void
}

export const INITIAL_CONV: ConvState = { phase: 'idle', candidates: [], failures: 0 }

function freshPersisted(): Persisted {
  return {
    patient: structuredClone(SEED_PATIENT),
    medicines: seedMedicines(),
    drafts: [],
    doseLog: {},
    meals: {},
    turns: [],
    sms: [],
    demo: { offsetMs: 0, mockStt: true, mockUtterance: '', forceMockLlm: false },
    disclaimerSpoken: false,
    remindedKeys: [],
    textScale: 0,
  }
}

export const useApp = create<AppState>()((set) => ({
  ...freshPersisted(),
  hydrated: false,
  started: false,
  role: 'patient',
  patientTab: 'home',
  chemistTab: 'upload',
  demoOpen: typeof location !== 'undefined' && location.pathname.startsWith('/demo'),
  config: { stt: 'mock', llm: 'mock', sms: 'mock' },
  offline: false,
  transcribing: false,
  conv: INITIAL_CONV,
  busy: false,
  set: (p) => set(p),
}))

export const getApp = useApp.getState

// ---------- Demo clock ----------
export function demoNow(): number {
  return Date.now() + getApp().demo.offsetMs
}

/** Jump the demo clock to a time today, or `days` days ahead. */
export function jumpDemoTo(hhmm: string, days = 0): void {
  const today = istParts(demoNow()).date
  const date = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
  const target = istAt(date, hhmm)
  setDemo({ offsetMs: target - Date.now() })
  // allow reminders at/after the new time to fire again
  getApp().set({
    remindedKeys: getApp().remindedKeys.filter((k) => !k.includes(`@${date}T`) || (k.split('T')[1] ?? '') < hhmm),
  })
}

export function shiftDemo(ms: number): void {
  setDemo({ offsetMs: getApp().demo.offsetMs + ms })
}

export function setDemo(p: Partial<DemoSettings>): void {
  getApp().set({ demo: { ...getApp().demo, ...p } })
}

// ---------- Persistence (IndexedDB) ----------
const KEY = 'dawadost:v1'
const PERSISTED_KEYS: (keyof Persisted)[] = [
  'patient', 'medicines', 'drafts', 'doseLog', 'meals', 'turns', 'sms', 'demo', 'disclaimerSpoken', 'remindedKeys', 'textScale',
]

export async function hydrate(): Promise<void> {
  try {
    const saved = await idbGet<Partial<Persisted>>(KEY)
    if (saved) getApp().set({ ...freshPersisted(), ...saved })
  } catch (e) {
    console.warn('[DawaDost] hydrate failed', e)
  }
  getApp().set({ hydrated: true })
  let t: ReturnType<typeof setTimeout> | undefined
  useApp.subscribe((s, prev) => {
    if (!PERSISTED_KEYS.some((k) => s[k] !== prev[k])) return
    clearTimeout(t)
    t = setTimeout(() => {
      const snapshot = Object.fromEntries(PERSISTED_KEYS.map((k) => [k, getApp()[k]]))
      idbSet(KEY, snapshot).catch((e) => console.warn('[DawaDost] persist failed', e))
    }, 250)
  })
}

export function resetDemoData(): void {
  const keepPhones = getApp().config
  const fresh = freshPersisted()
  fresh.patient.caregiver.phone = keepPhones.caregiverPhone ?? ''
  fresh.patient.chemist.phone = keepPhones.chemistPhone ?? ''
  getApp().set({
    ...fresh,
    demo: { ...fresh.demo, mockStt: getApp().demo.mockStt, forceMockLlm: getApp().demo.forceMockLlm },
    conv: INITIAL_CONV,
    lastReply: undefined,
    lastTranscript: undefined,
    explanation: undefined,
    reminder: undefined,
    emergency: undefined,
  })
}

// ---------- Helpers ----------
export const verifiedMedicines = (s: AppState = getApp()): Medicine[] =>
  s.medicines.filter((m) => m.status === 'verified')

export const medicineById = (id: string, s: AppState = getApp()): Medicine | undefined =>
  s.medicines.find((m) => m.id === id)

/** Today's logged meals (demo clock). */
export const todayMeals = (s: AppState = getApp()): Partial<Record<Meal, number>> => s.meals[istParts(demoNow()).date] ?? {}

export function logMeal(meal: Meal): void {
  const s = getApp()
  const { date } = istParts(demoNow())
  s.set({ meals: { ...s.meals, [date]: { ...s.meals[date], [meal]: demoNow() } } })
}

export function addTurn(turn: Turn): void {
  getApp().set({ turns: [...getApp().turns, turn].slice(-200) })
}
