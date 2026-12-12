import { json } from './env.js'

const hits = new Map<string, number[]>() // per instance; best effort on serverless

/** Origin allow-list, optional demo access code and a per-IP rate limit. Returns a response to send, or null. */
export function guard(req: Request, route: string, perMin: number): Response | null {
  const origins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const origin = req.headers.get('origin') ?? ''
  if (origins.length && !origins.includes(origin)) return json({ error: 'forbidden' }, 403)
  const code = process.env.DEMO_ACCESS_CODE
  if (code && req.headers.get('x-demo-code') !== code) return json({ error: 'forbidden' }, 403)
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  const now = Date.now()
  const key = `${route}:${ip}`
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000)
  if (recent.length >= perMin) return json({ error: 'slow down' }, 429)
  hits.set(key, [...recent, now])
  return null
}

/** Test helper: forget all counted requests. */
export function resetGuard(): void {
  hits.clear()
}
