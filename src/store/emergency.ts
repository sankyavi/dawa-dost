// Emergency flow (spec §8): red panel + Call 108 immediately; ask; SMS caregiver on yes/unclear/10 s silence.
import { detectEmergency } from '../conversation/emergency'
import type { TemplateLang } from '../conversation/lang'
import { hasAny, normalize } from '../conversation/normalize'
import { R } from '../conversation/replyBuilder'
import { sendSms, tts } from '../providers'
import { addTurn, demoNow, getApp } from './store'

export const EMERGENCY_TIMEOUT_MS = 10_000
let timer: ReturnType<typeof setTimeout> | undefined

const FINE = ['theek hoon', 'thik hoon', 'theek hu', 'thik hu', 'ठीक हूं', 'ठीक हूँ', 'sab theek', 'सब ठीक', 'im fine', 'i am fine', 'i am ok', 'im ok', 'im okay', 'i am okay', 'no emergency', 'koi emergency nahi', 'कोई इमरजेंसी नहीं', 'galti se', 'by mistake']
const NO = ['nahi', 'nahin', 'na', 'नहीं', 'ना', 'no', 'nope']
const YES = ['haan', 'han', 'ha', 'हाँ', 'हां', 'yes', 'yeah', 'ji', 'जी', 'help', 'madad', 'मदद', 'bachao', 'बचाओ']

export function classifyEmergencyAnswer(text: string): 'yes' | 'no' | 'unclear' {
  const t = normalize(text)
  if (!t) return 'unclear'
  if (detectEmergency(t).matched) return 'yes'
  if (hasAny(t, FINE)) return 'no'
  const yes = hasAny(t, YES)
  const no = hasAny(t, NO)
  if (no && !yes) return 'no'
  if (yes) return 'yes'
  return 'unclear'
}

export function openEmergency(transcript: string, lang: TemplateLang): void {
  clearTimeout(timer)
  const s = getApp()
  if (detectEmergency(transcript).kind === 'self_harm') return openSupport(transcript, lang)
  s.set({ emergency: { kind: 'medical', transcript, openedAt: Date.now(), alerted: false }, reminder: undefined })
  const q = R.emergencyQuestion(lang)
  addTurn({ at: demoNow(), speaker: 'dawadost', text: q, lang })
  // Start the 10 s window when the question has finished playing (or immediately if TTS is unavailable).
  void tts.speak(q, lang).then(() => {
    const e = getApp().emergency
    if (!e || e.answer) return
    getApp().set({ emergency: { ...e, askedAt: Date.now() } })
    timer = setTimeout(() => {
      const cur = getApp().emergency
      if (cur && !cur.answer) void alertCaregiver('timeout')
    }, EMERGENCY_TIMEOUT_MS)
  })
}

/**
 * G18: self-harm words. A calm support panel with Tele-MANAS 14416 and 108, and one text to the
 * family straight away. No countdown, no yes/no: it stays until she closes it.
 */
function openSupport(transcript: string, lang: TemplateLang): void {
  const s = getApp()
  s.set({ emergency: { kind: 'self_harm', transcript, openedAt: Date.now(), alerted: false }, reminder: undefined })
  const p = s.patient
  const msg = R.selfHarmSupport(p.caregiver.name, lang)
  addTurn({ at: demoNow(), speaker: 'dawadost', text: msg, lang })
  void tts.speak(msg, lang)
  void textFamilySupport()
}

async function textFamilySupport(): Promise<void> {
  const e = getApp().emergency
  if (!e || e.alerted) return
  getApp().set({ emergency: { ...e, alerted: true } })
  const p = getApp().patient
  // Same as the red panel: the SMS provider falls back to the demo phone when none is saved.
  // Not her words: only that she may need support, and what to do.
  await sendSms(p.caregiver.phone, `DawaDost alert: ${p.name} may be in distress and need support. Please call now. Tele-MANAS helpline: 14416.`, `Caregiver (${p.caregiver.name})`)
}

export async function handleEmergencyReply(text: string): Promise<void> {
  // The support panel isn't a question: anything said keeps it open (a new danger word still escalates).
  if (getApp().emergency?.kind === 'self_harm') {
    if (detectEmergency(text).kind === 'medical') {
      getApp().set({ emergency: undefined })
      openEmergency(text, getApp().conv.lang ?? 'hi')
    }
    return
  }
  const answer = classifyEmergencyAnswer(text)
  if (answer === 'no') {
    closeEmergency()
    return
  }
  await alertCaregiver(answer)
}

export async function alertCaregiver(reason: 'yes' | 'unclear' | 'timeout'): Promise<void> {
  clearTimeout(timer)
  const s = getApp()
  const e = s.emergency
  if (!e) return
  s.set({ emergency: { ...e, answer: e.answer === 'yes' ? 'yes' : reason } })
  if (e.alerted) return
  s.set({ emergency: { ...getApp().emergency!, alerted: true } })
  const p = s.patient
  const said = e.transcript ? ` ${p.name} said: '${e.transcript}'.` : ''
  await sendSms(p.caregiver.phone, `DawaDost alert: ${p.name} may need help.${said} Please call now.`, `Caregiver (${p.caregiver.name})`)
  const lang: TemplateLang = getApp().conv.lang ?? 'hi'
  const msg = lang === 'hi' ? `${p.caregiver.name} को संदेश भेज दिया है। 108 पर कॉल कीजिए।` : `A message has been sent to ${p.caregiver.name}. Please call 108.`
  addTurn({ at: demoNow(), speaker: 'dawadost', text: msg, lang })
  await tts.speak(msg, lang)
}

/** Only on a clear "no" (spoken or the "I'm OK" button). */
export function closeEmergency(): void {
  clearTimeout(timer)
  tts.stop()
  const lang: TemplateLang = getApp().conv.lang ?? 'hi'
  getApp().set({ emergency: undefined })
  const msg = R.okay(lang)
  addTurn({ at: demoNow(), speaker: 'dawadost', text: msg, lang })
  void tts.speak(msg, lang)
}
