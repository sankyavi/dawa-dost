import type { ProviderConfig } from '../../shared/types'
import { getApp } from '../store/store'
import type { Llm, SpeechToText } from './interfaces'
import { mockLlm } from './llm/mock'
import { remoteLlm } from './llm/remote'
import { mockStt } from './stt/mock'
import { wisprStt } from './stt/wispr'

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
        caregiver: { ...s.patient.caregiver, phone: config.caregiverPhone ?? s.patient.caregiver.phone },
        chemist: { ...s.patient.chemist, phone: config.chemistPhone ?? s.patient.chemist.phone },
      },
      // Real STT configured → default the demo toggle to it on first load.
      demo: config.stt === 'wispr' && s.demo.mockUtterance === '' ? { ...s.demo, mockStt: false } : s.demo,
    })
  } catch {
    // Local `vite` dev without /api, or offline: stay fully mock.
    getApp().set({ config: { stt: 'mock', llm: 'mock', sms: 'mock' } })
  }
}

export function useRealStt(): boolean {
  const s = getApp()
  return s.config.stt === 'wispr' && !s.demo.mockStt
}

export function stt(): SpeechToText {
  if (!useRealStt()) return mockStt
  return {
    async transcribe(audio, ctx) {
      try {
        const r = await wisprStt.transcribe(audio, ctx)
        getApp().set({ offline: false })
        return r
      } catch (e) {
        console.warn('[DawaDost] STT failed, falling back to mock', e)
        getApp().set({ offline: true })
        return mockStt.transcribe(audio, ctx)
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
