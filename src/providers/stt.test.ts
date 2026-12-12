import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const remote = vi.fn()
vi.mock('./stt/remote', () => ({ remoteStt: { transcribe: (...a: unknown[]) => remote(...a) } }))

const { stt } = await import('./index')
const { SttError } = await import('./stt/errors')
const { getApp } = await import('../store/store')

const ctx = { expectedLanguages: ['hi', 'en'], vocabulary: [] }
const audio = new Blob(['x'])

beforeEach(() => {
  remote.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  getApp().set({
    config: { stt: 'sarvam', llm: 'mock', sms: 'mock' },
    demo: { ...getApp().demo, mockStt: false, mockUtterance: 'sugar wali goli kab leni hai' },
    sttError: undefined,
  })
})
afterEach(() => vi.restoreAllMocks())

describe('stt() with a real engine', () => {
  it('returns the engine text and clears an earlier error', async () => {
    getApp().set({ sttError: 'server' })
    remote.mockResolvedValue({ text: 'BP ki goli', language: 'hi', provider: 'sarvam' })
    expect(await stt().transcribe(audio, ctx)).toEqual({ text: 'BP ki goli', language: 'hi', provider: 'sarvam' })
    expect(getApp().sttError).toBeUndefined()
  })

  it('on failure returns failed and empty text, never the demo phrase', async () => {
    remote.mockRejectedValue(new SttError('auth'))
    const r = await stt().transcribe(audio, ctx)
    expect(r).toEqual({ text: '', provider: 'remote', failed: true })
    expect(getApp().sttError).toBe('auth')
  })

  it('treats an unknown error as a network failure', async () => {
    remote.mockRejectedValue(new Error('boom'))
    expect((await stt().transcribe(audio, ctx)).failed).toBe(true)
    expect(getApp().sttError).toBe('network')
  })
})
