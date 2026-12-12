// Browser audio (webm/opus or mp4/aac) → 16 kHz mono 16-bit PCM WAV, base64, as the speech engine expects.
import { audioContext } from './recorder'

const TARGET_RATE = 16000

export async function decodeTo16kMono(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer()
  const ctx = audioContext()
  if (!ctx) throw new Error('AudioContext unavailable')
  // Safari still needs the callback form in some versions.
  const decoded: AudioBuffer = await new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(buf, resolve, reject)
    if (p && typeof p.then === 'function') p.then(resolve, reject)
  })
  const length = Math.max(1, Math.ceil(decoded.duration * TARGET_RATE))
  const OAC = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext
  const offline = new OAC(1, length, TARGET_RATE)
  const src = offline.createBufferSource()
  src.buffer = decoded // multi-channel input is down-mixed to the 1-channel destination
  src.connect(offline.destination)
  src.start()
  const rendered = await offline.startRendering()
  return rendered.getChannelData(0)
}

export function encodeWav(samples: Float32Array, sampleRate = TARGET_RATE): ArrayBuffer {
  const out = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(out)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true) // PCM chunk size
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate * 2, true) // byte rate
  v.setUint16(32, 2, true) // block align
  v.setUint16(34, 16, true) // bits per sample
  str(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return out
}

export function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return btoa(bin)
}

/** Split samples into pieces of at most maxSeconds (pure, so it can be unit tested). */
export function splitSamples(samples: Float32Array, maxSeconds: number, rate = TARGET_RATE): Float32Array[] {
  const step = Math.max(1, Math.floor(maxSeconds * rate))
  const out: Float32Array[] = []
  for (let i = 0; i < samples.length; i += step) out.push(samples.subarray(i, i + step))
  return out
}

/** Decode, resample and cut into WAV pieces the speech engine accepts in one request each. */
export async function toWav16kParts(blob: Blob, maxSeconds: number): Promise<{ parts: string[]; seconds: number }> {
  const samples = await decodeTo16kMono(blob)
  return {
    parts: splitSamples(samples, maxSeconds).map((p) => toBase64(encodeWav(p))),
    seconds: samples.length / TARGET_RATE,
  }
}
