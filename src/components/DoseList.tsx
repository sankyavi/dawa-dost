import { useMemo } from 'react'
import type { DoseEvent } from '../../shared/types'
import { formatTime, label } from '../conversation/replyBuilder'
import { todayDoses } from '../domain/schedule'
import { useNow } from '../lib/useNow'
import { tapMedicine } from '../store/conversation'
import { useApp } from '../store/store'
import { MedPhoto } from './MedPhoto'
import { StatusChip } from './StatusChip'

export function useTodayDoses(): DoseEvent[] {
  const now = useNow(5000)
  const medicines = useApp((s) => s.medicines)
  const log = useApp((s) => s.doseLog)
  return todayDoses(medicines, now, log)
}

export function DoseList() {
  const doses = useTodayDoses()
  const medicines = useApp((s) => s.medicines)
  const byId = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines])
  return (
    <ul className="space-y-3">
      {doses.map((d) => {
        const m = byId.get(d.medicineId)
        if (!m) return null
        return (
          <li key={d.key}>
            <button
              onClick={() => void tapMedicine(m.id)}
              className={`perforated flex w-full items-stretch gap-3 overflow-hidden rounded-2xl border-2 bg-card text-left ${d.status === 'due' ? 'border-saffron' : 'border-line'}`}
            >
              <MedPhoto med={m} className="w-28 shrink-0 self-stretch" />
              <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 py-2 pr-3">
                <span className="font-display text-2xl leading-tight font-extrabold tabular-nums">{formatTime(d.time, 'hi')}</span>
                <span className="text-xl leading-tight font-bold">{label(m)}</span>
                <span className="truncate text-lg text-ink-2">“{m.nicknames[0] ?? m.purpose}”</span>
                <span><StatusChip status={d.status} /></span>
              </span>
            </button>
          </li>
        )
      })}
      {doses.length === 0 && <li className="rounded-2xl bg-card p-4 text-ink-2">आज कोई वेरिफ़ाइड दवा नहीं। · No verified medicines today.</li>}
    </ul>
  )
}
