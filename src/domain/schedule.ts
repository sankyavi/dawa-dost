import type { DoseEvent, DoseLogEntry, Medicine, TimeOfDay } from '../../shared/types'
import { istAt, istParts } from './time'

export const SLOT_TIMES: Record<TimeOfDay, string> = {
  morning: '08:30',
  afternoon: '14:00',
  evening: '20:30',
  night: '21:30',
}

export const UNCONFIRMED_AFTER_MS = 30 * 60_000
export const SNOOZE_MS = 15 * 60_000

const ORDER: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night']

export function deriveSchedule(times: TimeOfDay[]): string[] {
  return ORDER.filter((t) => times.includes(t)).map((t) => SLOT_TIMES[t])
}

export function slotForTime(time: string): TimeOfDay | undefined {
  return ORDER.find((t) => SLOT_TIMES[t] === time)
}

export function doseKey(medicineId: string, date: string, time: string): string {
  return `${medicineId}@${date}T${time}`
}

export function doseStatus(scheduledAt: number, now: number, log?: DoseLogEntry): DoseEvent['status'] {
  if (log?.status === 'taken') return 'taken'
  if (log?.status === 'finished') return 'finished'
  if (log?.status === 'snoozed' && log.snoozedUntil && now < log.snoozedUntil) return 'snoozed'
  if (now < scheduledAt) return 'upcoming'
  const ref = Math.max(scheduledAt, log?.snoozedUntil ?? 0)
  return now < ref + UNCONFIRMED_AFTER_MS ? 'due' : 'unconfirmed'
}

/** Today's dose events (IST) for VERIFIED medicines only, sorted by time. */
export function todayDoses(medicines: Medicine[], now: number, log: Record<string, DoseLogEntry>): DoseEvent[] {
  const { date } = istParts(now)
  const events: DoseEvent[] = []
  for (const m of medicines) {
    if (m.status !== 'verified') continue
    const addedAt = Date.parse(m.verifiedBy?.at ?? '') // NaN (no limit) when unknown
    for (const time of m.schedule) {
      const key = doseKey(m.id, date, time)
      const scheduledAt = istAt(date, time)
      const entry = log[key]
      // A medicine added at 1 pm has no missed 8:30 dose that day (unless one was already logged).
      if (!entry && scheduledAt < addedAt) continue
      events.push({
        key,
        medicineId: m.id,
        scheduledAt,
        time,
        status: doseStatus(scheduledAt, now, entry),
        confirmedAt: entry?.status === 'taken' ? entry.at : undefined,
        snoozedUntil: entry?.snoozedUntil,
      })
    }
  }
  return events.sort((a, b) => a.scheduledAt - b.scheduledAt || a.medicineId.localeCompare(b.medicineId))
}
