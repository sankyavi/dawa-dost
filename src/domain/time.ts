// All demo times are India Standard Time (UTC+5:30, no DST).
const IST_OFFSET_MS = 330 * 60 * 1000

export interface IstParts {
  date: string // YYYY-MM-DD
  hh: number
  mm: number
}

export function istParts(ms: number): IstParts {
  const d = new Date(ms + IST_OFFSET_MS)
  const date = d.toISOString().slice(0, 10)
  return { date, hh: d.getUTCHours(), mm: d.getUTCMinutes() }
}

/** Epoch ms for a given IST date (YYYY-MM-DD) and HH:MM. */
export function istAt(date: string, hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  const base = Date.parse(`${date}T00:00:00Z`)
  return base + ((h ?? 0) * 60 + (m ?? 0)) * 60_000 - IST_OFFSET_MS
}

export function hhmm(ms: number): string {
  const p = istParts(ms)
  return `${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}`
}

/** ISO string with +05:30 offset, for LLM context. */
export function istIso(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS)
  return d.toISOString().replace('Z', '+05:30')
}

export function formatShortDate(iso: string): string {
  const d = new Date(Date.parse(iso) + IST_OFFSET_MS)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`
}

export const istHour = (ms: number): number => istParts(ms).hh

/** "Sat, 13 Dec" in India time. English in both languages: it sits on the English line. */
export function formatDay(ms: number): string {
  const d = new Date(ms + IST_OFFSET_MS)
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return `${days[d.getUTCDay()]}, ${formatShortDate(new Date(ms).toISOString())}`
}
