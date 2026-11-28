// POST /api/transcribe  { audio: base64 16 kHz mono WAV, languages: string[], vocabulary: string[] }
// Wispr Flow REST API (docs: https://api-docs.wisprflow.ai). The raw text is returned untouched.
import { z } from 'zod/v4'
import { json, providerConfig } from './_lib/env.js'

export const maxDuration = 30
const WISPR_URL = 'https://platform-api.wisprflow.ai/api/v1/dash/api'

const Body = z.object({
  audio: z.string().min(100).max(4_000_000), // ≈ 90 s of 16 kHz WAV, under Vercel's 4.5 MB body cap
  languages: z.array(z.string().max(5)).max(5).default([]),
  vocabulary: z.array(z.string().max(80)).max(100).default([]),
})

export async function POST(request: Request): Promise<Response> {
  if (providerConfig().stt !== 'wispr') return json({ error: 'STT provider not configured' }, 503)
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return json({ error: 'bad request' }, 400)
  const { audio, languages, vocabulary } = parsed.data

  const res = await fetch(WISPR_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.WISPR_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      audio,
      language: languages, // ISO 639-1; a short list beats autodetect
      context: {
        // Wispr has no documented "disable rewriting" switch; a neutral app type with empty
        // textbox context is the least-formatting setup. The UI always shows this raw text.
        app: { name: 'DawaDost', type: 'other' },
        dictionary_context: vocabulary,
        textbox_contents: { before_text: '', selected_text: '', after_text: '' },
      },
    }),
  })
  if (!res.ok) {
    console.error('[transcribe] wispr', res.status, (await res.text().catch(() => '')).slice(0, 300))
    return json({ error: `wispr ${res.status}` }, 502)
  }
  const data = (await res.json()) as { text?: string; detected_language?: string; total_time?: number }
  return json({ text: data.text ?? '', language: data.detected_language, raw: { total_time: data.total_time } })
}
