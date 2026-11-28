import { toWav16kBase64 } from '../../audio/toWav'
import type { SpeechToText } from '../interfaces'

/** Wispr Flow via /api/transcribe (the API key stays server-side). */
export const wisprStt: SpeechToText = {
  async transcribe(audio, ctx) {
    if (!audio) throw new Error('no audio')
    const wav = await toWav16kBase64(audio)
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 20000)
    try {
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ audio: wav, languages: ctx.expectedLanguages, vocabulary: ctx.vocabulary }),
        signal: ctrl.signal,
      })
      if (!res.ok) throw new Error(`transcribe HTTP ${res.status}`)
      const data = (await res.json()) as { text: string; language?: string; raw?: unknown }
      return { text: data.text ?? '', language: data.language, raw: data.raw, provider: 'wispr' }
    } finally {
      clearTimeout(t)
    }
  },
}

let warmTimer: ReturnType<typeof setInterval> | undefined
/** Warm the Wispr connection while the patient screen is open (docs recommend ~60 s keep-alive). */
export function startWarmup(): () => void {
  const ping = () => fetch('/api/warmup', { method: 'POST' }).catch(() => undefined)
  void ping()
  clearInterval(warmTimer)
  warmTimer = setInterval(ping, 55_000)
  return () => clearInterval(warmTimer)
}
