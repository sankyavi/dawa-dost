import { json, providerConfig } from './_lib/env.js'

export function GET(): Response {
  return json(providerConfig())
}
