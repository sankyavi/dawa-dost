import type { Lang } from '../../../shared/types'
import type { TextToSpeech } from '../interfaces'

const BCP47: Record<Lang, string> = { hi: 'hi-IN', en: 'en-IN', kn: 'kn-IN', ta: 'ta-IN', te: 'te-IN' }
const supported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

let voices: SpeechSynthesisVoice[] = []
function loadVoices() {
  if (supported()) voices = window.speechSynthesis.getVoices()
}
if (supported()) {
  loadVoices()
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices)
}

export function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  if (!voices.length) loadVoices()
  const tag = BCP47[lang].toLowerCase()
  const base = lang
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-')
  const exact = voices.filter((v) => norm(v) === tag)
  const prefer = (vs: SpeechSynthesisVoice[]) =>
    vs.find((v) => /google/i.test(v.name)) ?? vs.find((v) => v.localService) ?? vs[0]
  if (exact.length) return prefer(exact)
  const sameBase = voices.filter((v) => norm(v).startsWith(base))
  if (sameBase.length) {
    if (lang === 'en') return prefer(sameBase.filter((v) => /en-(gb|in|au)/.test(norm(v)))) ?? prefer(sameBase)
    return prefer(sameBase)
  }
  return undefined
}

export function hasVoiceFor(lang: Lang): boolean {
  return !!pickVoice(lang)
}

let current: SpeechSynthesisUtterance | null = null

export const webSpeechTts: TextToSpeech & { unlock(): void } = {
  unlock() {
    if (!supported()) return
    // iOS Safari: speechSynthesis must first be used inside a user gesture.
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    window.speechSynthesis.speak(u)
  },
  speak(text: string, lang: Lang): Promise<void> {
    if (!supported() || !text.trim()) return Promise.resolve()
    const synth = window.speechSynthesis
    synth.cancel()
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text)
      u.lang = BCP47[lang]
      const v = pickVoice(lang)
      if (v) u.voice = v
      u.rate = 0.9
      current = u
      let done = false
      const finish = () => {
        if (done) return
        done = true
        clearTimeout(guard)
        if (current === u) current = null
        resolve()
      }
      // Some browsers drop `onend`; never hang the UI.
      const guard = setTimeout(finish, 2500 + text.length * 110)
      u.onend = finish
      u.onerror = finish
      synth.speak(u)
      if (synth.paused) synth.resume()
    })
  },
  stop() {
    if (supported()) window.speechSynthesis.cancel()
    current = null
  },
}
