import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetGuard } from '../api/_lib/guard.js'

const { POST } = await import('../api/transcribe.js')
const audio = Buffer.alloc(2000).toString('base64')
const req = (body: unknown) =>
  new Request('http://x/api/transcribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })
const sent = (fetch: ReturnType<typeof vi.fn>, i = 0) => {
  const [url, init] = fetch.mock.calls[i]! as [string, RequestInit & { headers: Record<string, string> }]
  return { url, headers: init.headers, form: init.body as FormData }
}

beforeEach(() => {
  vi.stubEnv('STT_PROVIDER', 'sarvam')
  vi.stubEnv('SARVAM_API_KEY', 'test-key')
  vi.stubEnv('ALLOWED_ORIGINS', '')
  vi.stubEnv('DEMO_ACCESS_CODE', '')
  resetGuard()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('/api/transcribe (Sarvam)', () => {
  it('returns 503 when no engine is configured', async () => {
    vi.stubEnv('STT_PROVIDER', 'mock')
    expect((await POST(req({ audio }))).status).toBe(503)
    vi.stubEnv('STT_PROVIDER', 'sarvam')
    vi.stubEnv('SARVAM_API_KEY', '')
    expect((await POST(req({ audio }))).status).toBe(503)
  })

  it('sends Hindi with code-mix and the medicine names as key terms', async () => {
    const fetch = vi.fn().mockResolvedValue(ok({ transcript: 'sugar wali kab', language_code: 'hi-IN', language_probability: 0.9 }))
    vi.stubGlobal('fetch', fetch)
    const r = await POST(req({ audio, languages: ['hi', 'en'], vocabulary: ['Metformin', 'Metformin', 'शुगर वाली', ''] }))
    expect(await r.json()).toMatchObject({ text: 'sugar wali kab', language: 'hi', confidence: 0.9, provider: 'sarvam' })
    const { url, headers, form } = sent(fetch)
    expect(url).toBe('https://api.sarvam.ai/speech-to-text')
    expect(headers['api-subscription-key']).toBe('test-key')
    expect(form.get('model')).toBe('saaras:v4')
    expect(form.get('mode')).toBe('codemix')
    expect(form.get('language_code')).toBe('hi-IN')
    expect(form.getAll('keyterms')).toHaveLength(1)
    expect(JSON.parse(form.get('keyterms') as string)).toEqual(['Metformin', 'शुगर वाली'])
    expect((form.get('file') as File).size).toBe(2000)
  })

  it.each([
    ['hi', 'hi-IN'],
    ['kn', 'kn-IN'],
    ['ta', 'ta-IN'],
    ['te', 'te-IN'],
    ['en', 'unknown'],
  ])('maps patient language %s to %s', async (lang, code) => {
    const fetch = vi.fn().mockResolvedValue(ok({ transcript: 'x' }))
    vi.stubGlobal('fetch', fetch)
    await POST(req({ audio, languages: [lang, 'en'] }))
    expect(sent(fetch).form.get('language_code')).toBe(code)
  })

  it('caps key terms at 50 and omits the field when there are none', async () => {
    const fetch = vi.fn().mockResolvedValue(ok({ transcript: 'x' }))
    vi.stubGlobal('fetch', fetch)
    await POST(req({ audio, vocabulary: Array.from({ length: 80 }, (_, i) => `med${i}`) }))
    expect(JSON.parse(sent(fetch).form.get('keyterms') as string)).toHaveLength(50)
    await POST(req({ audio }))
    expect(sent(fetch, 1).form.has('keyterms')).toBe(false)
  })

  it('retries a 429 once', async () => {
    vi.useFakeTimers()
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('rate', { status: 429 }))
      .mockResolvedValueOnce(ok({ transcript: 'second try' }))
    vi.stubGlobal('fetch', fetch)
    const p = POST(req({ audio }))
    await vi.advanceTimersByTimeAsync(1000)
    expect(await (await p).json()).toMatchObject({ text: 'second try' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('maps a rejected key to 502 and used-up credit to 503', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no', { status: 403 })))
    const r = await POST(req({ audio }))
    expect(r.status).toBe(502)
    expect(await r.json()).toEqual({ error: 'speech key rejected' })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":"insufficient_quota"}', { status: 400 })))
    const q = await POST(req({ audio }))
    expect(q.status).toBe(503)
    expect(await q.json()).toEqual({ error: 'speech credit used up' })
  })

  it('maps a network failure to 502', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    expect((await POST(req({ audio }))).status).toBe(502)
  })

  it('rejects audio over the size cap with 400 without calling the engine', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect((await POST(req({ audio: 'A'.repeat(1_400_001) }))).status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })
})
