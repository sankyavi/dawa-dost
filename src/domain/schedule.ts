import type { DoseEvent, DoseLogEntry, Meal, Medicine, Routine, TimeOfDay } from '../../shared/types'
import { istAt, istParts } from './time'

export const DEFAULT_ROUTINE: Routine = { breakfast: '07:00', lunch: '13:30', dinner: '20:30', sleep: '22:00' }

export const SLOT_TIMES: Record<TimeOfDay, string> = {
  morning: '08:30',
  afternoon: '14:00',
  evening: '20:30',
  night: '21:30',
}

export const UNCONFIRMED_AFTER_MS = 30 * 60_000
export const SNOOZE_MS = 15 * 60_000

const ORDER: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night']

/** The meal a slot is tied to; night is tied to bedtime instead. */
export const SLOT_MEAL: Partial<Record<TimeOfDay, Meal>> = { morning: 'breakfast', afternoon: 'lunch', evening: 'dinner' }

/** A medicine's slots in day order; schedule[i] is the clock time of slots[i]. */
export const slotsOf = (m: Pick<Medicine, 'times'>): TimeOfDay[] => ORDER.filter((t) => m.times.includes(t))

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const fromMin = (n: number) => {
  const d = ((n % 1440) + 1440) % 1440
  return `${String(Math.floor(d / 60)).padStart(2, '0')}:${String(d % 60).padStart(2, '0')}`
}
export const addMinutes = (t: string, n: number): string => fromMin(toMin(t) + n)

type Timing = Pick<Medicine, 'times'> & Partial<Pick<Medicine, 'food' | 'clock' | 'mealGapMin'>>

/**
 * Clock times for a medicine (G6). A time the chemist gave wins. Otherwise, from her routine:
 * before food = the meal minus the gap (30 min if none), after / with / any = at the meal,
 * night = half an hour before sleep. Without a routine (older data), the four fixed slot times.
 */
export function deriveSchedule(m: Timing, routine?: Routine): string[] {
  return slotsOf(m).map((slot) => {
    const fixed = m.clock?.[slot]
    if (fixed) return fixed
    if (!routine) return SLOT_TIMES[slot]
    const meal = SLOT_MEAL[slot]
    if (!meal) return addMinutes(routine.sleep, -30)
    return m.food === 'before' ? addMinutes(routine[meal], -(m.mealGapMin ?? 30)) : routine[meal]
  })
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
    const slots = slotsOf(m)
    m.schedule.forEach((time, i) => {
      const key = doseKey(m.id, date, time)
      const scheduledAt = istAt(date, time)
      const entry = log[key]
      // A medicine added at 1 pm has no missed 8:30 dose that day (unless one was already logged).
      if (!entry && scheduledAt < addedAt) return
      events.push({
        key,
        medicineId: m.id,
        scheduledAt,
        time,
        slot: slots[i] ?? 'morning',
        status: doseStatus(scheduledAt, now, entry),
        confirmedAt: entry?.status === 'taken' ? entry.at : undefined,
        snoozedUntil: entry?.snoozedUntil,
      })
    })
  }
  return events.sort((a, b) => a.scheduledAt - b.scheduledAt || a.medicineId.localeCompare(b.medicineId))
}

/** Taken, but after it had turned "missed?" (G12). */
export const isLate = (d: Pick<DoseEvent, 'scheduledAt' | 'confirmedAt'>): boolean =>
  d.confirmedAt !== undefined && d.confirmedAt > d.scheduledAt + UNCONFIRMED_AFTER_MS
