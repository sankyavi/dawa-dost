import { apiHeaders } from '../apiHeaders'
import type { ExtractedMedicine, Interpretation, Medicine } from '../../../shared/types'
import type { Llm } from '../interfaces'

async function call<T>(op: string, payload: unknown, timeoutMs = 15000): Promise<T> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch('/api/llm', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ op, payload }),
      signal: ctrl.signal,
    })
    if (!res.ok) throw new Error(`llm ${op} HTTP ${res.status}`)
    return (await res.json()) as T
  } finally {
    clearTimeout(t)
  }
}

/** Server-side LLM via /api/llm. Keys never reach the browser. */
export const remoteLlm: Llm = {
  extractPrescription: (imageBase64) =>
    call<{ medicines: ExtractedMedicine[] }>('extract', { imageBase64 }, 45000).then((r) => r.medicines),
  mergeVoiceNote: (card, transcript, others = []) => call<Partial<Medicine>>('merge', { card, transcript, others }, 20000),
  interpret: (input) => call<Interpretation>('interpret', input, 12000),
  simpleExplanation: (med, lang) => call<{ text: string }>('explain', { med, lang }, 15000).then((r) => r.text),
}
