// POST /api/llm  { op: 'interpret' | 'extract' | 'merge' | 'explain', payload }
// The key stays here. Any provider failure → non-2xx, and the browser falls back to the rule-based mock.
import { z } from 'zod/v4'
import { ExtractionSchema, InterpretationSchema } from '../shared/schemas.js'
import type { Interpretation, Medicine } from '../shared/types.js'
import { json, providerConfig } from './_lib/env.js'
import { guard } from './_lib/guard.js'
import {
  EXTRACT_SYSTEM, ExplainOut, ExtractOut, INTERPRET_SYSTEM, InterpretOut, MERGE_SYSTEM, MergeOut,
  explainSystem, explainUserContent, interpretUserContent, mergeUserContent,
} from './_lib/llm/prompts.js'
import { InvalidOutputError, RefusalError, structuredFor, type Provider } from './_lib/llm/providers.js'

export const maxDuration = 60

const MAX_BODY = 4_000_000 // Vercel caps request bodies at 4.5 MB

const Med = z.object({
  id: z.string().max(100), name: z.string().max(200), strength: z.string().max(100), dose: z.string().max(100),
  times: z.array(z.enum(['morning', 'afternoon', 'evening', 'night'])), food: z.enum(['before', 'after', 'with', 'any']),
  purpose: z.string().max(200), nicknames: z.array(z.string().max(100)).max(20),
  appearance: z.object({ tablet: z.string().max(200), strip: z.string().max(200) }), durationDays: z.number().optional(),
}).loose()

const Body = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('interpret'),
    payload: z.object({
      transcript: z.string().max(1000),
      detectedLanguage: z.string().max(20).optional(),
      medicines: z.array(Med).max(30),
      nowIso: z.string().max(40),
      state: z.object({ phase: z.string().max(40), pendingIntent: z.string().max(40).optional(), candidates: z.array(z.string().max(100)).max(30) }).loose(),
    }),
  }),
  z.object({ op: z.literal('extract'), payload: z.object({ imageBase64: z.string().max(MAX_BODY) }) }),
  z.object({
    op: z.literal('merge'),
    payload: z.object({
      card: Med,
      transcript: z.string().max(3000),
      others: z.array(z.object({ name: z.string().max(100), purpose: z.string().max(200), nicknames: z.array(z.string().max(100)).max(20) })).max(30).optional(),
    }),
  }),
  z.object({ op: z.literal('explain'), payload: z.object({ med: Med, lang: z.string().max(5) }) }),
])

export async function POST(request: Request): Promise<Response> {
  const blocked = guard(request, 'llm', 30)
  if (blocked) return blocked
  const cfg = providerConfig()
  if (cfg.llm === 'mock') return json({ error: 'LLM provider not configured' }, 503)
  const len = Number(request.headers.get('content-length') ?? 0)
  if (len > MAX_BODY) return json({ error: 'payload too large' }, 413)

  let body: z.infer<typeof Body>
  try {
    const parsed = Body.safeParse(await request.json())
    if (!parsed.success) return json({ error: 'bad request' }, 400)
    body = parsed.data
  } catch {
    return json({ error: 'bad request' }, 400)
  }

  const structured = structuredFor(cfg.llm as Provider)
  try {
    switch (body.op) {
      case 'interpret':
        return json(await interpret(structured, body.payload as never))
      case 'extract': {
        const { imageBase64 } = body.payload
        const out = await structured({ schema: ExtractOut, system: EXTRACT_SYSTEM, text: 'Read this prescription.', image: { base64: imageBase64, mediaType: sniff(imageBase64) }, mode: 'careful' })
        const medicines = out.medicines.map((m) => ({ ...m, durationDays: m.durationDays ?? undefined }))
        return json(ExtractionSchema.parse({ medicines }))
      }
      case 'merge': {
        const card = body.payload.card as unknown as Medicine
        const others = body.payload.others ?? []
        const o = await structured({ schema: MergeOut, system: MERGE_SYSTEM, text: mergeUserContent(card, body.payload.transcript, others), mode: 'careful' })
        const patch: Partial<Medicine> = {}
        if (o.strength) patch.strength = o.strength
        if (o.dose) patch.dose = o.dose
        if (o.times?.length) patch.times = o.times
        if (o.food) patch.food = o.food
        if (o.purpose) patch.purpose = o.purpose
        if (o.durationDays) patch.durationDays = o.durationDays
        if (o.nicknames?.length) patch.nicknames = o.nicknames
        if (o.tablet || o.strip) patch.appearance = { tablet: o.tablet ?? card.appearance.tablet, strip: o.strip ?? card.appearance.strip }
        // Rules: only well-formed values, and only medicines that exist. The chemist still accepts each one.
        const slots = new Set(patch.times ?? card.times)
        const clock = Object.fromEntries((o.clockTimes ?? []).filter((c) => slots.has(c.slot) && /^([01]\d|2[0-3]):[0-5]\d$/.test(c.time)).map((c) => [c.slot, c.time]))
        if (Object.keys(clock).length) patch.clock = clock
        if (o.mealGapMin && o.mealGapMin >= 5 && o.mealGapMin <= 120) patch.mealGapMin = o.mealGapMin
        const known = new Map(others.map((x) => [x.name.trim().toLowerCase(), x.name]))
        const apart = (o.separateFrom ?? [])
          .filter((x) => known.has(x.name.trim().toLowerCase()) && x.hours >= 1 && x.hours <= 12)
          .map((x) => ({ name: known.get(x.name.trim().toLowerCase())!, hours: Math.round(x.hours) }))
        if (apart.length) patch.separateFrom = apart
        if (o.warnings?.length) patch.warnings = [...new Set(o.warnings)]
        return json(patch)
      }
      case 'explain': {
        const lang = body.payload.lang === 'hi' ? 'hi' : 'en'
        const med = body.payload.med as unknown as Medicine
        const o = await structured({ schema: ExplainOut, system: explainSystem(lang), text: explainUserContent(med), mode: 'fast' })
        // Safety net: an explanation must never carry numbers (doses/times come only from templates).
        if (/[0-9०-९]/.test(o.text) || o.text.length > 300) return json({ error: 'rejected explanation' }, 422)
        return json({ text: o.text.trim() })
      }
    }
  } catch (e) {
    const kind = e instanceof RefusalError ? 'refusal' : e instanceof InvalidOutputError ? 'invalid_output' : 'provider_error'
    console.error(`[llm] ${body.op} ${kind}`, e instanceof Error ? e.message : e)
    return json({ error: kind }, 502)
  }
}

type Structured = ReturnType<typeof structuredFor>
type InterpretPayload = { transcript: string; detectedLanguage?: string; medicines: Medicine[]; nowIso: string; state: { phase: string; pendingIntent?: string; candidates: string[] } }

/** Spec §7.2: validate; on invalid output retry once, then treat as `unclear`. */
async function interpret(structured: Structured, p: InterpretPayload): Promise<Interpretation> {
  const ids = new Set(p.medicines.map((m) => m.id))
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const o = await structured({ schema: InterpretOut, system: INTERPRET_SYSTEM, text: interpretUserContent(p), mode: 'fast' })
      const matchedOn = [...new Set(o.matchedOn)]
      const candidate: Interpretation = {
        intent: o.intent,
        language: o.language,
        languageConfidence: Math.max(0, Math.min(1, o.languageConfidence)),
        candidateMedicineIds: [...new Set(o.candidateMedicineIds)].filter((id) => ids.has(id)),
        matchedOn,
        optionIndex: o.optionIndex ?? undefined,
        timeOfDay: o.timeOfDay ?? undefined,
        meal: o.meal ?? undefined,
      }
      const v = InterpretationSchema.safeParse(candidate)
      if (v.success) return v.data as Interpretation
    } catch (e) {
      if (!(e instanceof InvalidOutputError)) throw e
    }
  }
  return { intent: 'unclear', language: 'unknown', languageConfidence: 0, candidateMedicineIds: [], matchedOn: [] }
}

function sniff(b64: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (b64.startsWith('iVBOR')) return 'image/png'
  if (b64.startsWith('UklGR')) return 'image/webp'
  return 'image/jpeg'
}
