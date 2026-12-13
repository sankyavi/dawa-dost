// Family setup (G1): the form's rules, kept pure so they can be tested.
import type { Lang, Patient, Routine } from '../../shared/types'

export interface SetupForm {
  name: string
  age: string
  language: Lang
  familyName: string
  relation: string
  familyPhone: string
  routine: Routine
  chemistName: string
  chemistPhone: string
}

export type SetupField = keyof Omit<SetupForm, 'routine' | 'language'> | 'routine'

/** Indian mobile number: 10 digits starting 6–9, with an optional +91 / 0 prefix. Returns E.164 or null. */
export function normalizePhone(raw: string): string | null {
  const s = raw.replace(/[\s()-]/g, '')
  const m = /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(s)
  return m ? `+91${m[1]}` : null
}

const ORDER: (keyof Routine)[] = ['breakfast', 'lunch', 'dinner', 'sleep']

/** Every problem with the form, by field. Empty means it can be saved. */
export function setupErrors(f: SetupForm): Partial<Record<SetupField, string>> {
  const e: Partial<Record<SetupField, string>> = {}
  if (!f.name.trim()) e.name = 'Enter their name'
  const age = Number(f.age)
  if (!/^\d{1,3}$/.test(f.age.trim()) || age < 1 || age > 120) e.age = 'Age in years, 1 to 120'
  if (!f.familyName.trim()) e.familyName = 'Enter your name'
  if (!normalizePhone(f.familyPhone)) e.familyPhone = 'A 10-digit mobile number'
  if (f.chemistPhone.trim() && !normalizePhone(f.chemistPhone)) e.chemistPhone = 'A 10-digit mobile number, or leave it empty'
  const times = ORDER.map((k) => f.routine[k])
  if (times.some((t) => !/^\d{2}:\d{2}$/.test(t))) e.routine = 'Fill in every time'
  else if (times.some((t, i) => i > 0 && t <= times[i - 1]!)) e.routine = 'Times must go in order: breakfast, lunch, dinner, then sleep'
  return e
}

export function formFromPatient(p: Patient, routine: Routine): SetupForm {
  return {
    name: p.name,
    age: p.age ? String(p.age) : '',
    language: p.language,
    familyName: p.caregiver.name,
    relation: p.caregiver.relation || 'son',
    familyPhone: p.caregiver.phone,
    routine: { ...(p.routine ?? routine) },
    chemistName: p.chemist.name,
    chemistPhone: p.chemist.phone,
  }
}

/** The saved patient. Call only when setupErrors() is empty. */
export function patientFromForm(f: SetupForm, base: Patient): Patient {
  return {
    ...base,
    name: f.name.trim(),
    age: Number(f.age),
    language: f.language,
    caregiver: { name: f.familyName.trim(), relation: f.relation.trim() || 'son', phone: normalizePhone(f.familyPhone)! },
    chemist: { name: f.chemistName.trim(), phone: f.chemistPhone.trim() ? normalizePhone(f.chemistPhone)! : '' },
    routine: { ...f.routine },
  }
}
