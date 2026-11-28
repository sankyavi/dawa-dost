// POST /api/warmup — pre-warms Wispr's connection to cut first-request latency.
import { json, providerConfig } from './_lib/env.js'

export async function POST(): Promise<Response> {
  if (providerConfig().stt !== 'wispr') return json({ status: 'skipped' })
  try {
    const res = await fetch('https://platform-api.wisprflow.ai/api/v1/dash/warmup_dash', {
      headers: { authorization: `Bearer ${process.env.WISPR_API_KEY}` },
    })
    return json({ status: res.ok ? 'warmed' : `wispr ${res.status}` })
  } catch {
    return json({ status: 'error' }, 502)
  }
}
