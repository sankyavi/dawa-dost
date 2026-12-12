// Sarvam Saaras speech-to-text (docs: https://docs.sarvam.ai/api-reference-docs/speech-to-text/transcribe).
import { EngineError, type SttEngine } from './types.js'

const SARVAM_URL = 'https://api.sarvam.ai/speech-to-text'
const BCP47: Record<string, string> = { hi: 'hi-IN', kn: 'kn-IN', ta: 'ta-IN', te: 'te-IN' }

export const sarvam: SttEngine = {
  name: 'sarvam',
  maxSeconds: 29, // the REST endpoint takes up to 30 s per request
  configured: () => !!process.env.SARVAM_API_KEY,
  async transcribe({ wav, languages, vocabulary }) {
    const form = new FormData()
    form.append('file', new Blob([wav as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }), 'question.wav')
    form.append('model', process.env.SARVAM_STT_MODEL || 'saaras:v4')
    form.append('mode', 'codemix') // Hindi in Devanagari, English words kept in Latin script
    // English-first patients often answer in Hindi too, so let Sarvam detect for them.
    form.append('language_code', BCP47[languages[0] ?? ''] ?? 'unknown')
    const terms = [...new Set(vocabulary.filter(Boolean))].slice(0, 50).map((t) => t.slice(0, 64))
    if (terms.length) form.append('keyterms', JSON.stringify(terms)) // one field holding a JSON array
    const res = await fetch(SARVAM_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': process.env.SARVAM_API_KEY! },
      body: form,
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) throw new EngineError(res.status, (await res.text().catch(() => '')).slice(0, 300))
    const d = (await res.json()) as { transcript?: string; language_code?: string | null; language_probability?: number }
    return {
      text: d.transcript ?? '',
      language: d.language_code?.split('-')[0],
      confidence: d.language_probability,
      provider: 'sarvam',
    }
  },
}
