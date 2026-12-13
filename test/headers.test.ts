import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// server/index.ts (Docker) repeats vercel.json's security headers; they must not drift apart.
describe('security headers', () => {
  it('match between vercel.json and the Docker server', () => {
    const vercel = JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] }
    const server = readFileSync('server/index.ts', 'utf8')
    for (const { key, value } of vercel.headers[0]!.headers) {
      expect(server).toContain(`'${key.toLowerCase()}'`)
      expect(server).toContain(value)
    }
  })
})
