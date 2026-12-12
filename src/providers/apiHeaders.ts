// Headers for every /api call. `?code=…` in the URL is kept for the tab so the server's
// DEMO_ACCESS_CODE guard (api/_lib/guard.ts) lets the demo through.
const KEY = 'dawadost-code'

function storedCode(): string | null {
  if (typeof window === 'undefined') return null
  const fromUrl = new URLSearchParams(location.search).get('code')
  if (fromUrl) sessionStorage.setItem(KEY, fromUrl)
  return sessionStorage.getItem(KEY)
}

export function apiHeaders(): Record<string, string> {
  const code = storedCode()
  return { 'content-type': 'application/json', ...(code ? { 'x-demo-code': code } : {}) }
}
