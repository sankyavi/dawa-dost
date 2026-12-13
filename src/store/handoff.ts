// Handing the patient's phone to the chemist and back (G3, G4, G13).
// Chemist mode lives on her phone: no chemist account, no QR. It shows only her first name, age,
// language and medicines; it ends on hand-back, on Exit, or after 5 minutes idle.
import { R, label, startsWhen } from '../conversation/replyBuilder'
import type { TemplateLang } from '../conversation/lang'
import type { Reply } from '../conversation/types'
import { showChemist } from '../lib/route'
import { sendSms, tts } from '../providers'
import { INITIAL_CONV, addTurn, demoNow, getApp, medicineById } from './store'

export const CHEMIST_IDLE_MS = 5 * 60_000

const patientLang = (): TemplateLang => (getApp().patient.language === 'en' ? 'en' : 'hi')

/** Patient tapped "नई पर्ची जोड़ें": the hand-over screen. */
export function startHandoff(): void {
  const L = patientLang()
  tts.stop()
  getApp().set({ handoff: 'give' })
  void tts.speak(R.giveToChemist(L), L)
}

export function cancelHandoff(): void {
  tts.stop()
  getApp().set({ handoff: undefined })
}

/** The chemist tapped "I'm the chemist". */
export function startChemistSession(): void {
  tts.stop()
  getApp().set({
    chemistSession: { startedAt: demoNow(), lastActive: demoNow(), verifiedIds: [] },
    handoff: undefined,
    exitAsk: undefined,
    lastReply: undefined,
    lastTranscript: undefined,
    explanation: undefined,
  })
  showChemist(true)
}

/** Any tap or key in chemist mode keeps the session alive. */
export function touchChemist(): void {
  const s = getApp().chemistSession
  if (s && demoNow() - s.lastActive > 5_000) getApp().set({ chemistSession: { ...s, lastActive: demoNow() } })
}

/** Exit / "Done: hand back": warn first if cards are still unverified (E2). */
export function requestHandBack(): void {
  getApp().set({ exitAsk: undefined, handoff: getApp().drafts.length ? 'unverified' : 'back' })
}

export function keepChecking(): void {
  getApp().set({ handoff: undefined, exitAsk: undefined })
}

export function confirmHandBack(): void {
  getApp().set({ handoff: 'back' })
}

/** The patient tapped "ठीक है": back to her home, tell her what was added, text the family once (E3–E5). */
export async function finishHandBack(): Promise<void> {
  const s = getApp()
  const session = s.chemistSession
  if (!session) return
  const meds = [...new Set(session.verifiedIds)].map((id) => medicineById(id)).filter((m) => m?.status === 'verified').map((m) => m!)
  s.set({ chemistSession: undefined, handoff: undefined, exitAsk: undefined, conv: INITIAL_CONV })
  showChemist(false)
  const L = patientLang()
  const text = meds.length ? R.handBack(meds, startsWhen(meds, demoNow(), L), L) : R.handBackNone(L)
  const reply: Reply = { kind: 'info', text, lang: L, medicineIds: meds.map((m) => m.id), buttons: [] }
  getApp().set({ lastReply: reply, lastTranscript: undefined })
  addTurn({ at: demoNow(), speaker: 'dawadost', text, lang: L })
  void tts.speak(text, L)
  if (meds.length) await textFamily(meds)
}

/** One SMS to the registered family number only, never to anyone else (E4). */
async function textFamily(meds: NonNullable<ReturnType<typeof medicineById>>[]): Promise<void> {
  const { patient } = getApp()
  if (!patient.caregiver.phone) return
  const by = patient.chemist.name || meds[0]!.verifiedBy?.name || 'Your chemist'
  const n = meds.length
  const body = `DawaDost: ${by} added ${n} medicine${n === 1 ? '' : 's'} for ${patient.name}: ${meds.map(label).join(', ')}. Reminders start ${startsWhen(meds, demoNow(), 'en')}.`
  await sendSms(patient.caregiver.phone, body, `Family (${patient.caregiver.name})`)
}

/** Called by the scheduler tick: 5 minutes without a tap (demo clock) ends chemist mode. Drafts stay unverified. */
export function checkChemistIdle(now = demoNow()): void {
  const s = getApp().chemistSession
  if (s && now - s.lastActive > CHEMIST_IDLE_MS) void finishHandBack()
}
