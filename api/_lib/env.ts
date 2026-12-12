import type { ProviderConfig } from '../../shared/types.js'
import { sttEngine } from './stt/index.js'

const pick = <T extends string>(v: string | undefined, allowed: readonly T[], fallback: T): T =>
  (allowed as readonly string[]).includes(v ?? '') ? (v as T) : fallback

export function providerConfig(): ProviderConfig {
  const e = process.env
  const llm = pick(e.LLM_PROVIDER, ['mock', 'anthropic', 'openai', 'gemini'] as const, 'mock')
  const sms = pick(e.SMS_PROVIDER, ['mock', 'twilio'] as const, 'mock')
  const engine = sttEngine()
  return {
    // A provider only counts as live if its key is present.
    stt: engine?.name ?? 'mock',
    sttMaxSeconds: engine?.maxSeconds,
    llm:
      (llm === 'anthropic' && e.ANTHROPIC_API_KEY) ||
      (llm === 'openai' && e.OPENAI_API_KEY) ||
      (llm === 'gemini' && e.GEMINI_API_KEY)
        ? llm
        : 'mock',
    sms: sms === 'twilio' && e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && e.TWILIO_FROM ? 'twilio' : 'mock',
    caregiverPhone: e.DEMO_CAREGIVER_PHONE || undefined,
    chemistPhone: e.DEMO_CHEMIST_PHONE || undefined,
  }
}

export const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
