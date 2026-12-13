// Which unconfirmed doses the family should hear about, and when (G12).
// An hour after a dose nobody confirmed, one text to the family. If that hour falls between her
// bedtime and breakfast, the text waits for breakfast, and the night's doses go in one message.
import type { DoseEvent, DoseLogEntry, Medicine, Routine } from '../../shared/types'
import { todayDoses } from './schedule'
import { hhmm, istAt, istParts } from './time'

export const MISSED_TEXT_AFTER_MS = 60 * 60_000
/** Older than this (the app was closed, or the demo clock jumped far): drop it rather than text late. */
export const MISSED_STALE_MS = 3 * 60 * 60_000
const DAY_MS = 86_400_000

export interface MissedText {
  overnight: boolean
  doses: DoseEvent[]
}

/** When the text for a dose is due, and whether it was held overnight. */
export function textDueAt(d: Pick<DoseEvent, 'scheduledAt' | 'snoozedUntil'>, routine?: Routine): { at: number; overnight: boolean } {
  const at = Math.max(d.scheduledAt, d.snoozedUntil ?? 0) + MISSED_TEXT_AFTER_MS
  if (!routine || routine.sleep <= routine.breakfast) return { at, overnight: false }
  const t = hhmm(at)
  const { date } = istParts(at)
  if (t >= routine.sleep) return { at: istAt(istParts(at + DAY_MS).date, routine.breakfast), overnight: true }
  if (t < routine.breakfast) return { at: istAt(date, routine.breakfast), overnight: true }
  return { at, overnight: false }
}

/** Texts to send now: daytime doses together, held overnight doses together. `sent`: dose keys already texted. */
export function missedTexts(
  medicines: Medicine[],
  now: number,
  log: Record<string, DoseLogEntry>,
  sent: readonly string[],
  routine?: Routine,
): MissedText[] {
  const seen = new Set(sent)
  const doses = [...todayDoses(medicines, now - DAY_MS, log), ...todayDoses(medicines, now, log)]
  const day: DoseEvent[] = []
  const night: DoseEvent[] = []
  for (const d of doses) {
    const entry = log[d.key]
    if (seen.has(d.key) || entry?.status === 'taken' || entry?.status === 'finished') continue
    const due = textDueAt({ scheduledAt: d.scheduledAt, snoozedUntil: entry?.snoozedUntil }, routine)
    if (due.at > now || now - due.at > MISSED_STALE_MS) continue
    ;(due.overnight ? night : day).push(d)
  }
  return [
    ...(night.length ? [{ overnight: true, doses: night }] : []),
    ...(day.length ? [{ overnight: false, doses: day }] : []),
  ]
}
