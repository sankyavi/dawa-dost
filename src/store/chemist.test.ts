import { beforeEach, describe, expect, it, vi } from 'vitest'

const remote = vi.fn()
vi.mock('../providers/stt/remote', () => ({ remoteStt: { transcribe: (...a: unknown[]) => remote(...a) } }))

const { transcribeNote } = await import('./chemist')
const { getApp } = await import('./store')

const SAMPLE = 'Raat ko khane ke baad ek goli'

beforeEach(() => {
  remote.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  getApp().set({ config: { stt: 'sarvam', llm: 'mock', sms: 'mock' }, demo: { ...getApp().demo, mockStt: false } })
})

describe('chemist voice note with a real engine', () => {
  it('uses what the engine heard', async () => {
    remote.mockResolvedValue({ text: 'subah khali pet', provider: 'sarvam' })
    expect(await transcribeNote(new Blob(['x']), SAMPLE)).toEqual({ text: 'subah khali pet', provider: 'sarvam' })
  })

  it('throws on an empty transcript instead of using the sample note', async () => {
    remote.mockResolvedValue({ text: '  ', provider: 'sarvam' })
    await expect(transcribeNote(new Blob(['x']), SAMPLE)).rejects.toThrow()
  })

  it('throws when the engine fails', async () => {
    remote.mockRejectedValue(new Error('down'))
    await expect(transcribeNote(new Blob(['x']), SAMPLE)).rejects.toThrow()
  })

  it('mock mode still returns the chosen sample', async () => {
    getApp().set({ demo: { ...getApp().demo, mockStt: true } })
    expect(await transcribeNote(null, SAMPLE)).toEqual({ text: SAMPLE, provider: 'mock' })
  })
})
