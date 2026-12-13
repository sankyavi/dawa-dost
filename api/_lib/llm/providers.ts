// One `structured()` call per provider: system + user content (+ optional image) → JSON validated by Zod.
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod/v4'

export interface StructuredRequest<T> {
  schema: z.ZodType<T>
  system: string
  text: string
  image?: { base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' }
  /** 'fast' for interpret (latency), 'careful' for reading prescriptions. */
  mode: 'fast' | 'careful'
}

export class InvalidOutputError extends Error {}
export class RefusalError extends Error {}

export type Provider = 'anthropic' | 'openai' | 'gemini'
export type StructuredFn = <T>(req: StructuredRequest<T>) => Promise<T>

/** Server-side limits, kept under the browser's own (12 s for interpret, 45 s for extract). */
const timeoutMs = (mode: StructuredRequest<unknown>['mode']) => (mode === 'fast' ? 10_000 : 40_000)

// ---------- Anthropic (primary) ----------
let anthropic: Anthropic | undefined
const anthropicModel = () => process.env.ANTHROPIC_MODEL || 'claude-opus-5-5'

const anthropicStructured: StructuredFn = async (req) => {
  anthropic ??= new Anthropic({ maxRetries: 0 })
  const content: Anthropic.Beta.BetaContentBlockParam[] = []
  if (req.image) content.push({ type: 'image', source: { type: 'base64', media_type: req.image.mediaType, data: req.image.base64 } })
  content.push({ type: 'text', text: req.text })
  const res = await anthropic.beta.messages.parse({
    model: anthropicModel(),
    max_tokens: 16000,
    // Server-side refusal fallback (routes a declined request to a fallback model in the same call).
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: req.system,
    messages: [{ role: 'user', content }],
    output_config: { effort: req.mode === 'fast' ? 'low' : 'medium', format: betaZodOutputFormat(req.schema) },
  }, { timeout: timeoutMs(req.mode) })
  if (res.stop_reason === 'refusal') throw new RefusalError(res.stop_details?.category ?? 'refusal')
  if (res.parsed_output == null) throw new InvalidOutputError(`no parsed output (stop_reason=${res.stop_reason})`)
  return res.parsed_output as z.infer<typeof req.schema>
}

// ---------- OpenAI (thin adapter, same prompts + schema) ----------
const openaiStructured: StructuredFn = async (req) => {
  const model = process.env.OPENAI_MODEL || 'gpt-5-mini'
  const user: unknown[] = [{ type: 'text', text: req.text }]
  if (req.image) user.unshift({ type: 'image_url', image_url: { url: `data:${req.image.mediaType};base64,${req.image.base64}` } })
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: `${req.system}\n\nRespond with JSON matching this schema:\n${JSON.stringify(z.toJSONSchema(req.schema))}` },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(timeoutMs(req.mode)),
  })
  if (!res.ok) throw new Error(`openai HTTP ${res.status}`)
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  return parseJson(req.schema, data.choices?.[0]?.message?.content)
}

// ---------- Gemini (thin adapter) ----------
const geminiStructured: StructuredFn = async (req) => {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite' // ~1 s; 3.5-flash took 5–30 s
  const parts: unknown[] = [{ text: req.text }]
  if (req.image) parts.unshift({ inline_data: { mime_type: req.image.mediaType, data: req.image.base64 } })
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '', 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: `${req.system}\n\nRespond with JSON matching this schema:\n${JSON.stringify(z.toJSONSchema(req.schema))}` }] },
      contents: [{ role: 'user', parts }],
      // No responseJsonSchema: enforcing it made Hindi explanations come back in Latin script, not Devanagari.
      generationConfig: { responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(timeoutMs(req.mode)),
  })
  if (!res.ok) throw new Error(`gemini HTTP ${res.status}`)
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
  return parseJson(req.schema, data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join(''))
}

function parseJson<T>(schema: z.ZodType<T>, raw: string | undefined): T {
  try {
    const parsed = schema.safeParse(JSON.parse(raw ?? ''))
    if (parsed.success) return parsed.data
  } catch {
    /* fall through */
  }
  throw new InvalidOutputError('invalid JSON from model')
}

export function structuredFor(p: Provider): StructuredFn {
  return p === 'anthropic' ? anthropicStructured : p === 'openai' ? openaiStructured : geminiStructured
}
