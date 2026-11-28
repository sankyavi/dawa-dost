import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const structured = vi.fn()
vi.mock('../api/_lib/llm/providers.js', async (orig) => ({
  ...(await orig<typeof import('../api/_lib/llm/providers.js')>()),
  structuredFor: () => structured,
}))

const { POST: llm } = await import('../api/llm.js')
const { POST: sms } = await import('../api/sms.js')
const { InvalidOutputError } = await import('../api/_lib/llm/providers.js')

const req = (body: unknown) => new Request('http://x/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const med = { id: 'metformin', name: 'Metformin', strength: '500mg', dose: '1 tablet', times: ['morning'], food: 'after', purpose: 'sugar', nicknames: [], appearance: { tablet: 'white', strip: 'red strip' } }
const interpretBody = { op: 'interpret', payload: { transcript: 'sugar wali kab', medicines: [med], nowIso: '2026-11-28T08:30:00+05:30', state: { phase: 'idle', candidates: [] } } }
const good = { intent: 'dose_timing', language: 'hi', languageConfidence: 1.4, candidateMedicineIds: ['metformin', 'invented'], matchedOn: ['purpose'], optionIndex: null, timeOfDay: null }

beforeEach(() => {
  vi.stubEnv('LLM_PROVIDER', 'anthropic')
  vi.stubEnv('ANTHROPIC_API_KEY', 'test')
  structured.mockReset()
})
afterEach(() => vi.unstubAllEnvs())

describe('/api/llm', () => {
  it('returns 503 when no LLM is configured (client falls back to mock)', async () => {
    vi.stubEnv('LLM_PROVIDER', 'mock')
    expect((await llm(req(interpretBody))).status).toBe(503)
  })

  it('interpret: drops invented ids, clamps confidence, nulls → undefined', async () => {
    structured.mockResolvedValueOnce(good)
    const r = await llm(req(interpretBody))
    const out = await r.json()
    expect(out.candidateMedicineIds).toEqual(['metformin'])
    expect(out.languageConfidence).toBe(1)
    expect(out).not.toHaveProperty('optionIndex')
  })

  it('interpret: invalid output is retried once, then becomes unclear', async () => {
    structured.mockRejectedValue(new InvalidOutputError('bad'))
    const out = await (await llm(req(interpretBody))).json()
    expect(structured).toHaveBeenCalledTimes(2)
    expect(out.intent).toBe('unclear')
  })

  it('provider errors return 502 so the browser uses the rule-based fallback', async () => {
    structured.mockRejectedValue(new Error('network'))
    expect((await llm(req(interpretBody))).status).toBe(502)
  })

  it('explain: rejects any text containing numbers (doses only come from templates)', async () => {
    structured.mockResolvedValueOnce({ text: 'Take 2 tablets at 8.' })
    expect((await llm(req({ op: 'explain', payload: { med, lang: 'en' } }))).status).toBe(422)
    structured.mockResolvedValueOnce({ text: 'Metformin helps control your sugar.' })
    expect(await (await llm(req({ op: 'explain', payload: { med, lang: 'en' } }))).json()).toEqual({ text: 'Metformin helps control your sugar.' })
  })

  it('rejects malformed bodies', async () => {
    expect((await llm(req({ op: 'hack', payload: {} }))).status).toBe(400)
  })
})

describe('/api/sms', () => {
  it('only messages the configured demo numbers', async () => {
    vi.stubEnv('SMS_PROVIDER', 'twilio')
    vi.stubEnv('TWILIO_ACCOUNT_SID', 'AC1')
    vi.stubEnv('TWILIO_AUTH_TOKEN', 't')
    vi.stubEnv('TWILIO_FROM', '+10000000000')
    vi.stubEnv('DEMO_CAREGIVER_PHONE', '+919800000001')
    const r = await sms(req({ to: '+919999999999', body: 'hi' }))
    expect(r.status).toBe(403)
  })
})
