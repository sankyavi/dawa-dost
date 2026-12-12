import { useEffect, useMemo, useState } from 'react'
import type { DoseEvent, DoseStatus, Medicine } from '../../shared/types'
import { formatTime, label } from '../conversation/replyBuilder'
import { todayDoses } from '../domain/schedule'
import { t, useUiLang, type UiLang } from '../i18n/strings'
import { buzz } from '../lib/haptics'
import { useNow } from '../lib/useNow'
import { markDosesTaken, tapMedicine, undoDoseTaken } from '../store/conversation'
import { useApp } from '../store/store'
import { MedPhoto } from './MedPhoto'
import { StatusIcon } from './StatusChip'

export function useTodayDoses(): DoseEvent[] {
  const now = useNow(5000)
  const medicines = useApp((s) => s.medicines)
  const log = useApp((s) => s.doseLog)
  return todayDoses(medicines, now, log)
}

const NOW: DoseStatus[] = ['due', 'snoozed', 'unconfirmed']
const DONE: DoseStatus[] = ['taken', 'finished']
type Row = { d: DoseEvent; m: Medicine }

/** Today's doses in three groups (U3): Now (large, with Taken), Later today (compact), Done (one line). */
export function DoseList() {
  const doses = useTodayDoses()
  const medicines = useApp((s) => s.medicines)
  const lang = useUiLang()
  const byId = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines])
  const [tick, setTick] = useState(0) // bumps on every Taken tap; shows the success tick
  useEffect(() => {
    if (!tick) return
    const id = setTimeout(() => setTick(0), 900)
    return () => clearTimeout(id)
  }, [tick])
  const onTaken = () => {
    buzz()
    setTick((n) => n + 1)
  }
  const rows: Row[] = doses.flatMap((d) => {
    const m = byId.get(d.medicineId)
    return m ? [{ d, m }] : []
  })
  if (!rows.length) return <p className="rounded-2xl bg-card p-4 text-ink-2">{t('noMeds', lang)}</p>

  const now = rows.filter((r) => NOW.includes(r.d.status))
  const later = rows.filter((r) => r.d.status === 'upcoming')
  const done = rows.filter((r) => DONE.includes(r.d.status))
  // Doses at the same time are taken together, so they share one card and one button.
  const bySlot = new Map<string, Row[]>()
  for (const r of now) bySlot.set(r.d.time, [...(bySlot.get(r.d.time) ?? []), r])
  const slots = [...bySlot.values()]

  return (
    <div className="space-y-4">
      {tick > 0 && (
        <div aria-hidden key={tick} className="pointer-events-none fixed inset-0 z-30 grid place-items-center">
          <span className="tick-pop grid h-28 w-28 place-items-center rounded-full bg-accent text-6xl font-extrabold text-paper shadow-lg">✓</span>
        </div>
      )}
      {slots.length > 0 && (
        <section aria-labelledby="dl-now" className="space-y-4">
          <h2 id="dl-now" className="text-xl font-extrabold">{t('takeNow', lang)}</h2>
          {slots.map((slot) => <NowCard key={slot[0]!.d.key} slot={slot} lang={lang} onTaken={onTaken} />)}
        </section>
      )}
      {later.length > 0 && (
        <section aria-labelledby="dl-later">
          <h2 id="dl-later" className="mb-2 text-xl font-extrabold">{t('laterToday', lang)}</h2>
          <ul className="space-y-2">
            {later.map(({ d, m }) => (
              <li key={d.key}>
                <button onClick={() => void tapMedicine(m.id)} className="flex w-full items-center gap-4 overflow-hidden rounded-2xl border-2 border-line bg-card pr-4 text-left">
                  <MedPhoto med={m} className="h-16 w-20 shrink-0" />
                  <span className="w-28 shrink-0 font-bold text-ink-2 tabular-nums">{formatTime(d.time, lang)}</span>
                  <span className="line-clamp-2 min-w-0 flex-1 font-bold">{label(m)}</span>
                  <StatusIcon status="upcoming" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {done.length > 0 && (
        <details className="group rounded-2xl border-2 border-accent/30 bg-accent-soft">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-4 text-lg font-bold text-accent-2">
            <StatusIcon status="taken" />
            {t('doneCount', lang, { n: done.length })}
            <span aria-hidden className="ml-auto text-ink-2 transition group-open:rotate-180">▾</span>
          </summary>
          <ul className="border-t border-accent/20 bg-card">
            {done.map(({ d, m }) => (
              <li key={d.key} className="flex min-h-14 items-center gap-2 px-4 py-1">
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{label(m)}</span>
                  <span className="block text-base text-ink-2 tabular-nums">{formatTime(d.time, lang)}</span>
                </span>
                {d.status === 'taken' && (
                  <button
                    onClick={() => undoDoseTaken(d.key, m.id)}
                    aria-label={`${label(m)} ${formatTime(d.time, 'en')}: undo taken`}
                    className="min-h-12 rounded-xl border-2 border-line px-3 text-base font-bold text-ink-2"
                  >
                    <span aria-hidden>↺ </span>{t('undo', lang)}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

const EDGE: Partial<Record<DoseStatus, string>> = { due: 'border-saffron', snoozed: 'border-saffron', unconfirmed: 'border-saffron' }

function NowCard({ slot, lang, onTaken }: { slot: Row[]; lang: UiLang; onTaken: () => void }) {
  const first = slot[0]!.d
  const missed = slot.every((r) => r.d.status === 'unconfirmed')
  const status: DoseStatus = missed ? 'unconfirmed' : (slot.find((r) => r.d.status === 'due') ?? slot[0]!).d.status
  const takeLabel = slot.length === 1 ? t('taken', lang) : slot.length === 2 ? t('tookBoth', lang) : t('tookAll', lang)
  return (
    <article className={`overflow-hidden rounded-2xl border-2 bg-card shadow-sm ${EDGE[status] ?? 'border-line'}`}>
      <p className="flex items-center gap-2 px-4 pt-3 text-lg font-bold">
        <StatusIcon status={status} />
        <span className="tabular-nums">{formatTime(first.time, lang)}</span>
        <span className="text-ink-2">· {t(`st_${status}`, lang)}</span>
      </p>
      <div className={`grid gap-3 p-3 ${slot.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {slot.map(({ d, m }) => (
          <button key={d.key} onClick={() => void tapMedicine(m.id)} className="perforated overflow-hidden rounded-xl border-2 border-line bg-card text-left">
            <MedPhoto med={m} className={`w-full ${slot.length > 1 ? 'aspect-[4/3]' : 'aspect-[16/9]'}`} />
            <span className="block px-2 py-2 leading-tight">
              <span className="line-clamp-2 text-lg font-bold">{label(m)}</span>
              <span className="line-clamp-2 text-base text-ink-2">“{m.nicknames[0] ?? m.purpose}”</span>
            </span>
          </button>
        ))}
      </div>
      <button
        onClick={() => {
          onTaken()
          markDosesTaken(slot.map(({ d, m }) => ({ doseKey: d.key, medicineId: m.id })))
        }}
        aria-label={`${slot.map((r) => label(r.m)).join(', ')} ${formatTime(first.time, 'en')}: mark taken`}
        className="min-h-16 w-full bg-accent text-xl font-extrabold text-paper"
      >
        <span aria-hidden>✓ </span>{takeLabel}
      </button>
    </article>
  )
}
