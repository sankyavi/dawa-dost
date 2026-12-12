// POST /api/transcribe  { audio: base64 16 kHz mono WAV, languages: string[], vocabulary: string[] }
// The engine is chosen by STT_PROVIDER (see api/_lib/stt). The raw text is returned untouched.
import { z } from 'zod/v4'
import { json } from './_lib/env.js'
import { guard } from './_lib/guard.js'
import { sttEngine } from './_lib/stt/index.js'
import { EngineError } from './_lib/stt/types.js'

export const maxDuration = 30

const Body = z.object({
  audio: z.string().min(100).max(1_400_000), // about 30 s of 16 kHz WAV
  languages: z.array(z.string().max(5)).max(5).default([]),
  vocabulary: z.array(z.string().max(80)).max(100).default([]),
})

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

export async function POST(request: Request): Promise<Response> {
  const blocked = guard(request, 'transcribe', 20)
  if (blocked) return blocked
  const engine = sttEngine()
  if (!engine) return json({ error: 'STT provider not configured' }, 503)
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return json({ error: 'bad request' }, 400)
  const { audio, languages, vocabulary } = parsed.data
  const call = () => engine.transcribe({ wav: Uint8Array.from(Buffer.from(audio, 'base64')), languages, vocabulary })
  try {
    try {
      return json(await call())
    } catch (e) {
      if (!(e instanceof EngineError && e.status === 429)) throw e
      await wait(1000) // rate limited: one retry
      return json(await call())
    }
  } catch (e) {
    const status = e instanceof EngineError ? e.status : 0
    const detail = e instanceof Error ? e.message : String(e)
    console.error(`[transcribe] ${engine.name}`, status, detail)
    if (status === 402 || detail.includes('insufficient_quota')) return json({ error: 'speech credit used up' }, 503)
    if (status === 401 || status === 403) return json({ error: 'speech key rejected' }, 502)
    return json({ error: 'speech service unavailable' }, 502)
  }
}
