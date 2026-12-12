import { apiHeaders } from './apiHeaders'
import type { SmsMessage } from '../../shared/types'
import { uid } from '../lib/id'
import { getApp } from '../store/store'

/** Sends via /api/sms when Twilio is live; ALWAYS mirrors into the visible caregiver/chemist phone log. */
export async function sendSms(to: string, body: string, toLabel: string): Promise<SmsMessage> {
  const s = getApp()
  const live = s.config.sms === 'twilio'
  let status: SmsMessage['status'] = 'sent'
  let error: string | undefined
  if (live) {
    try {
      const res = await fetch('/api/sms', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({ to, body }),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error ?? `HTTP ${res.status}`)
    } catch (e) {
      status = 'failed'
      error = e instanceof Error ? e.message : String(e)
    }
  }
  const msg: SmsMessage = { id: uid(), at: Date.now(), to, toLabel, body, provider: live ? 'twilio' : 'mock', status, error }
  getApp().set({ sms: [...getApp().sms, msg] })
  return msg
}
