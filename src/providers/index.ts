import type { ProviderConfig } from '../../shared/types'
import { getApp } from '../store/store'
import type { Llm, SpeechToText } from './interfaces'
import { mockLlm } from './llm/mock'
import { remoteLlm } from './llm/remote'
import { mockStt } from './stt/mock'
import { SttError } from './stt/errors'
import { remoteStt } from './stt/remote'

export { webSpeechTts as tts } from './tts/webSpeech'
export { sendSms } from './sms'

export async function loadConfig(): Promise<void> {
  try {
    const res = await fetch('/api/config')
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error(String(res.status))
    const config = (await res.json()) as ProviderConfig
    const s = getApp()
    s.set({
      config,
      patient: {
        ...s.patient,
        // A number typed in family setup wins; the server's demo numbers only fill blanks.
        caregiver: { ...s.patient.caregiver, phone: s.patient.caregiver.phone || config.caregiverPhone || '' },
        chemist: { ...s.patient.chemist, phone: s.patient.chemist.phone || config.chemistPhone || '' },
      },
      // Real voice whenever the server has an engine; ?mock forces the demo picker (for recording videos).
      demo: { ...s.demo, mockStt: config.stt === 'mock' || new URLSearchParams(location.search).has('mock') },
    })
  } catch {
    // Local `vite` dev without /api, or offline: stay fully mock.
    getApp().set({ config: { stt: 'mock', llm: 'mock', sms: 'mock' } })
  }
}

export function useRealStt(): boolean {
  const s = getApp()
  return s.config.stt !== 'mock' && !s.demo.mockStt
}

export function stt(): SpeechToText {
  if (!useRealStt()) return mockStt
  return {
    async transcribe(audio, ctx) {
      // A failure never falls back to the mock: that would answer the demo phrase, not her question.
      try {
        const r = await remoteStt.transcribe(audio, ctx)
        getApp().set({ sttError: undefined })
        return r
      } catch (e) {
        console.warn('[DawaDost] speech-to-text failed', e)
        getApp().set({ sttError: e instanceof SttError ? e.kind : 'network' })
        return { text: '', provider: 'remote', failed: true }
      }
    },
  }
}

/** LLM with automatic per-call fallback to the deterministic mock. */
export function llm(): Llm {
  const s = getApp()
  if (s.config.llm === 'mock' || s.demo.forceMockLlm) return mockLlm
  const wrap =
    <K extends keyof Llm>(k: K) =>
    async (...args: Parameters<Llm[K]>): Promise<Awaited<ReturnType<Llm[K]>>> => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const r = await (remoteLlm[k] as any)(...args)
        getApp().set({ offline: false })
        return r
      } catch (e) {
        console.warn(`[DawaDost] LLM ${k} failed, falling back to mock`, e)
        getApp().set({ offline: true })
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (mockLlm[k] as any)(...args)
      }
    }
  return {
    extractPrescription: wrap('extractPrescription'),
    mergeVoiceNote: wrap('mergeVoiceNote'),
    interpret: wrap('interpret'),
    simpleExplanation: wrap('simpleExplanation'),
  }
}
