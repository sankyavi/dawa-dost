// POST /api/sms { to, body } — Twilio. Only the configured demo numbers can be messaged,
// so this endpoint can't be abused as an open SMS relay.
import { z } from 'zod/v4'
import { json, providerConfig } from './_lib/env.js'
import { guard } from './_lib/guard.js'

const Body = z.object({ to: z.string().max(20), body: z.string().min(1).max(480) })
const digits = (s: string) => s.replace(/[^\d+]/g, '')

export async function POST(request: Request): Promise<Response> {
  const blocked = guard(request, 'sms', 5)
  if (blocked) return blocked
  const cfg = providerConfig()
  if (cfg.sms !== 'twilio') return json({ error: 'SMS provider not configured' }, 503)
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return json({ error: 'bad request' }, 400)
  const allowed = [cfg.caregiverPhone, cfg.chemistPhone].filter(Boolean).map((p) => digits(p!))
  const to = digits(parsed.data.to)
  if (!allowed.includes(to)) return json({ error: 'recipient not allowed' }, 403)

  const sid = process.env.TWILIO_ACCOUNT_SID!
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM!, Body: parsed.data.body }),
  })
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string; code?: number }
    console.error('[sms] twilio', res.status, err.code, err.message)
    return json({ error: err.message ?? `twilio ${res.status}` }, 502)
  }
  return json({ status: 'sent' })
}
