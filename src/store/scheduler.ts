// Reminder scheduler driven by the demo clock (spec §9).
import { FOOD_WORDS, MEAL_WORDS, hasAny, normalize } from '../conversation/normalize'
import { R, missedOvernightSms, missedSms } from '../conversation/replyBuilder'
import type { TemplateLang } from '../conversation/lang'
import { matchMedicines } from '../conversation/mockInterpret'
import { missedTexts } from '../domain/missed'
import { SNOOZE_MS, todayDoses } from '../domain/schedule'
import { uid } from '../lib/id'
import { istAt, istParts } from '../domain/time'
import { sendSms, tts } from '../providers'
import { requestRefill } from './conversation'
import { checkChemistIdle } from './handoff'
import { addTurn, demoNow, getApp, medicineById, setDemo } from './store'

const TAKEN = ['le li', 'le liya', 'kha li', 'kha liya', 'ले ली', 'ले लिया', 'खा ली', 'खा लिया', 'taken', 'took', 'took it', 'done', 'haan', 'han', 'हाँ', 'हां', 'yes', 'ho gaya', 'ho gayi', 'ji']
const LATER = ['baad mein', 'baad me', 'बाद में', 'thodi der', 'थोड़ी देर', 'later', 'snooze', 'abhi nahi', 'अभी नहीं', 'not now', 'nahi', 'नहीं', 'no']
const FINISHED = ['khatam', 'khtam', 'खत्म', 'ख़त्म', 'finished', 'ran out', 'run out', 'nahi bachi', 'नहीं बची', 'refill']

const profileLang = (): TemplateLang => (getApp().patient.language === 'en' ? 'en' : 'hi')
const remindKey = (key: string, snoozedUntil?: number) => (snoozedUntil ? `${key}#${snoozedUntil}` : key)

export function checkReminders(): void {
  const s = getApp()
  // Held while the phone is with the chemist (B8); shown after hand-back.
  if (!s.started || s.emergency || s.chemistSession || s.handoff) return
  const now = demoNow()
  const doses = todayDoses(s.medicines, now, s.doseLog)

  // Close an open reminder once its doses are no longer due (taken elsewhere, or 30 min → unconfirmed).
  if (s.reminder) {
    const open = doses.filter((d) => s.reminder!.doseKeys.includes(d.key) && d.status === 'due')
    if (open.length === 0) s.set({ reminder: undefined })
    return
  }
  const due = doses.filter((d) => d.status === 'due' && !s.remindedKeys.includes(remindKey(d.key, d.snoozedUntil)))
  if (!due.length) return
  const keys = due.map((d) => d.key)
  s.set({
    reminder: { doseKeys: keys, shownAt: Date.now() },
    lastTranscript: undefined, // the reminder shows only what is said after it opens
    remindedKeys: [...s.remindedKeys, ...due.map((d) => remindKey(d.key, d.snoozedUntil))].slice(-200),
  })
  const meds = [...new Set(due.map((d) => d.medicineId))].map((id) => medicineById(id)!).filter(Boolean)
  const L = profileLang() // reminders always in the profile language
  const lastDay = meds.filter((m) => due.some((d) => d.medicineId === m.id && d.courseDay && d.courseDay.day === d.courseDay.of))
  const text = R.reminder(meds, L, lastDay)
  addTurn({ at: now, speaker: 'dawadost', text, lang: L })
  void tts.speak(text, L)
}

/** The reminder's speaker button: say the same reminder again (nothing new is logged). */
export function replayReminder(): void {
  const s = getApp()
  if (!s.reminder) return
  const due = todayDoses(s.medicines, demoNow(), s.doseLog).filter((d) => s.reminder!.doseKeys.includes(d.key))
  const meds = [...new Set(due.map((d) => d.medicineId))].map((id) => medicineById(id)!).filter(Boolean)
  if (!meds.length) return
  const L = profileLang()
  const lastDay = meds.filter((m) => due.some((d) => d.medicineId === m.id && d.courseDay && d.courseDay.day === d.courseDay.of))
  tts.stop()
  void tts.speak(R.reminder(meds, L, lastDay), L)
}

/**
 * G12: an hour after a dose nobody confirmed, one text to the family (held to breakfast after
 * bedtime). Only "not confirmed": never anything the patient asked.
 */
export async function checkMissedDoses(now = demoNow()): Promise<void> {
  const s = getApp()
  if (!s.started) return
  const texts = missedTexts(s.medicines, now, s.doseLog, s.familyAlerts, s.patient.routine)
  if (!texts.length) return
  // Mark first, so a slow SMS can't be sent twice by the next tick.
  s.set({ familyAlerts: [...s.familyAlerts, ...texts.flatMap((t) => t.doses.map((d) => d.key))].slice(-500) })
  const { patient } = s
  for (const t of texts) {
    const items = t.doses.map((d) => ({ time: d.time, med: medicineById(d.medicineId)! })).filter((x) => x.med)
    if (!items.length) continue
    const body = t.overnight ? missedOvernightSms(patient.name, items) : missedSms(patient.name, items)
    const toLabel = `Family (${patient.caregiver.name || 'not set'})`
    if (!patient.caregiver.phone) {
      // L6: nothing is sent; the log says why.
      getApp().set({ sms: [...getApp().sms, { id: uid(), at: Date.now(), to: '', toLabel, body, provider: 'mock', status: 'failed', error: 'No family phone number in setup' }] })
      continue
    }
    await sendSms(patient.caregiver.phone, body, toLabel)
  }
}

let interval: ReturnType<typeof setInterval> | undefined
export function startScheduler(): void {
  clearInterval(interval)
  interval = setInterval(() => {
    checkChemistIdle()
    checkReminders()
    void checkMissedDoses()
  }, 1500)
  checkReminders()
}

export function triggerNextReminder(): void {
  const s = getApp()
  const now = demoNow()
  const doses = todayDoses(s.medicines, now, s.doseLog)
  const pending = doses.find((d) => d.status === 'due' && !s.remindedKeys.includes(remindKey(d.key, d.snoozedUntil)))
  if (pending) return checkReminders()
  const next = doses.find((d) => d.status === 'upcoming')
  if (next) {
    setDemo({ offsetMs: next.scheduledAt - Date.now() })
  } else {
    const tomorrow = new Date(Date.parse(`${istParts(now).date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
    const first = s.medicines.filter((m) => m.status === 'verified').flatMap((m) => m.schedule).sort()[0] ?? '08:30'
    setDemo({ offsetMs: istAt(tomorrow, first) - Date.now() })
  }
  setTimeout(checkReminders, 50)
}

function reminderDoses() {
  const s = getApp()
  if (!s.reminder) return []
  return todayDoses(s.medicines, demoNow(), s.doseLog).filter((d) => s.reminder!.doseKeys.includes(d.key))
}

export function reminderTaken(): void {
  const s = getApp()
  const log = { ...s.doseLog }
  const ds = reminderDoses()
  ds.forEach((d) => (log[d.key] = { status: 'taken', at: demoNow() }))
  s.set({ doseLog: log, reminder: undefined })
  const meds = ds.map((d) => medicineById(d.medicineId)!).filter(Boolean)
  const L = profileLang()
  const text = R.takenDone(meds, L)
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang: L })
  void tts.speak(text, L)
}

export function reminderSnooze(): void {
  const s = getApp()
  const log = { ...s.doseLog }
  const until = demoNow() + SNOOZE_MS
  reminderDoses().forEach((d) => (log[d.key] = { status: 'snoozed', at: demoNow(), snoozedUntil: until }))
  s.set({ doseLog: log, reminder: undefined })
  const L = profileLang()
  const text = R.snoozed(L)
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang: L })
  void tts.speak(text, L)
}

export async function reminderFinished(medicineId?: string): Promise<void> {
  const ds = reminderDoses()
  const id = medicineId ?? ds[0]?.medicineId
  const m = id ? medicineById(id) : undefined
  if (!m) return
  getApp().set({ reminder: undefined })
  await requestRefill(m.id)
  const L = profileLang()
  const text = R.refillSent(m, L)
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang: L })
  await tts.speak(text, L)
}

/** Voice reply while a reminder card is open. Returns false to let the normal pipeline handle it. */
export async function handleReminderReply(text: string): Promise<boolean> {
  const t = normalize(text)
  if (!t) return false
  if (hasAny(t, FINISHED)) {
    const ds = reminderDoses()
    const meds = ds.map((d) => medicineById(d.medicineId)!).filter(Boolean)
    const hit = matchMedicines(t, meds).ids
    if (meds.length === 1 || hit.length === 1) {
      await reminderFinished(hit[0] ?? meds[0]!.id)
      return true
    }
    return false
  }
  // "Nashta kar liya" / "khana kha liya" is a meal, not this dose: let the conversation handle it.
  if (hasAny(t, [...FOOD_WORDS, ...Object.values(MEAL_WORDS).flat()])) return false
  if (hasAny(t, TAKEN)) {
    reminderTaken()
    return true
  }
  if (hasAny(t, LATER)) {
    reminderSnooze()
    return true
  }
  return false
}
