import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { guard, resetGuard } from '../api/_lib/guard.js'

const req = (headers: Record<string, string> = {}) => new Request('http://x/api/llm', { method: 'POST', headers })

beforeEach(() => resetGuard())
afterEach(() => vi.unstubAllEnvs())

describe('API guard', () => {
  it('lets everything through when nothing is configured', () => {
    expect(guard(req(), 'llm', 30)).toBeNull()
  })

  it('rejects a site that is not in ALLOWED_ORIGINS', async () => {
    vi.stubEnv('ALLOWED_ORIGINS', 'https://dawa-dost-dusky.vercel.app, https://preview.vercel.app')
    expect(guard(req({ origin: 'https://evil.example' }), 'llm', 30)?.status).toBe(403)
    expect(guard(req(), 'llm', 30)?.status).toBe(403)
    expect(guard(req({ origin: 'https://preview.vercel.app' }), 'llm', 30)).toBeNull()
  })

  it('requires the demo code when DEMO_ACCESS_CODE is set', () => {
    vi.stubEnv('DEMO_ACCESS_CODE', 'chai')
    expect(guard(req(), 'llm', 30)?.status).toBe(403)
    expect(guard(req({ 'x-demo-code': 'coffee' }), 'llm', 30)?.status).toBe(403)
    expect(guard(req({ 'x-demo-code': 'chai' }), 'llm', 30)).toBeNull()
  })

  it('rate-limits per route and per IP', () => {
    const from = (ip: string) => req({ 'x-forwarded-for': `${ip}, 10.0.0.1` })
    for (let i = 0; i < 20; i++) expect(guard(from('1.1.1.1'), 'transcribe', 20)).toBeNull()
    expect(guard(from('1.1.1.1'), 'transcribe', 20)?.status).toBe(429)
    expect(guard(from('2.2.2.2'), 'transcribe', 20)).toBeNull()
    expect(guard(from('1.1.1.1'), 'llm', 30)).toBeNull()
  })
})
