import { sarvam } from './sarvam.js'
import type { SttEngine } from './types.js'

const ENGINES: Record<string, SttEngine> = { sarvam }

/** The configured engine, or null (the app then stays on demo voice). */
export function sttEngine(): SttEngine | null {
  const e = ENGINES[process.env.STT_PROVIDER ?? '']
  return e?.configured() ? e : null
}
