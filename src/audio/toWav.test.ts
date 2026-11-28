import { describe, expect, it } from 'vitest'
import { encodeWav, toBase64 } from './toWav'

describe('WAV encoding for Wispr', () => {
  it('writes a 16 kHz mono 16-bit PCM header and clamps samples', () => {
    const buf = encodeWav(new Float32Array([0, 1, -1, 2]))
    const v = new DataView(buf)
    const tag = (o: number) => String.fromCharCode(...new Uint8Array(buf, o, 4))
    expect(tag(0)).toBe('RIFF')
    expect(tag(8)).toBe('WAVE')
    expect(v.getUint16(20, true)).toBe(1) // PCM
    expect(v.getUint16(22, true)).toBe(1) // mono
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint16(34, true)).toBe(16) // bits
    expect(v.getUint32(40, true)).toBe(8) // 4 samples × 2 bytes
    expect(v.getInt16(46, true)).toBe(32767)
    expect(v.getInt16(48, true)).toBe(-32768)
    expect(v.getInt16(50, true)).toBe(32767) // 2 → clamped
    expect(toBase64(buf).startsWith('UklGR')).toBe(true)
  })
})
