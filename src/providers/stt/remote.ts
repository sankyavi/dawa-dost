import { toWav16kParts } from '../../audio/toWav'
import { getApp } from '../../store/store'
import { apiHeaders } from '../apiHeaders'
import type { SpeechToText } from '../interfaces'
import { SttError } from './errors'

/** Server speech-to-text through /api/transcribe; the API key stays on the server. */
export const remoteStt: SpeechToText = {
  async transcribe(audio, ctx) {
    if (!audio) throw new SttError('too_short')
    const max = (getApp().config.sttMaxSeconds ?? 29) - 1
    const { parts, seconds } = await toWav16kParts(audio, max)
    if (seconds < 0.4) throw new SttError('too_short') // an accidental tap costs nothing
    const texts: string[] = []
    let language: string | undefined
    let provider = 'remote'
    for (const part of parts) {
      const ctrl = new AbortController()
      const t = setTimeout(() => ctrl.abort(), 25_000)
      try {
        const res = await fetch('/api/transcribe', {
          method: 'POST',
          headers: apiHeaders(),
          body: JSON.stringify({ audio: part, languages: ctx.expectedLanguages, vocabulary: ctx.vocabulary }),
          signal: ctrl.signal,
        })
        if (!res.ok) throw SttError.fromStatus(res.status)
        const d = (await res.json()) as { text?: string; language?: string; provider?: string }
        if (d.text) texts.push(d.text)
        language ??= d.language
        provider = d.provider ?? provider
      } catch (e) {
        throw e instanceof SttError ? e : new SttError('network')
      } finally {
        clearTimeout(t)
      }
    }
    return { text: texts.join(' '), language, provider }
  },
}
