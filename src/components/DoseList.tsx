import { useEffect, useMemo, useState } from 'react'
import type { DoseEvent, Medicine } from '../../shared/types'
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

export type Primary = 'answer' | 'call' | 'taken' | 'mic'

/**
 * One filled button on the patient's screen at a time, so a tired user never has to choose.
 * Priority: answer the question asked > call the chemist when told to > mark a due dose taken > speak.
 */
export function usePrimary(): Primary {
  const reply = useApp((s) => s.lastReply)
  const doses = useTodayDoses()
  if (reply?.yesNo) return 'answer'
  if (reply?.buttons.includes('call_chemist')) return 'call'
  if (doses.some((d) => d.status === 'due' || d.status === 'snoozed')) return 'taken'
  return 'mic'
}

type Row = { d: DoseEvent; m: Medicine }

/** Group rows by dose time, keeping order: doses at the same time are taken together. */
function bySlot(rows: Row[]): Row[][] {
  const map = new Map<string, Row[]>()
  for (const r of rows) map.set(r.d.time, [...(map.get(r.d.time) ?? []), r])
  return [...map.values()]
}

const Chevron = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`h-5 w-5 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 6 6 6-6 6" />
  </svg>
)
export { Chevron }

/** Today's doses: the one to take now (a single tinted panel), missed ones, later today, and done. */
export function DoseList() {
  const doses = useTodayDoses()
  const medicines = useApp((s) => s.medicines)
  const lang = useUiLang()
  const primary = usePrimary()
  const byId = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines])
  const [tick, setTick] = useState(0) // bumps on every Taken tap; shows the success tick
  useEffect(() => {
    if (!tick) return
    const id = setTimeout(() => setTick(0), 900)
    return () => clearTimeout(id)
  }, [tick])
  const take = (slot: Row[]) => {
    buzz()
    setTick((n) => n + 1)
    markDosesTaken(slot.map(({ d, m }) => ({ doseKey: d.key, medicineId: m.id })))
  }

  const rows: Row[] = doses.flatMap((d) => {
    const m = byId.get(d.medicineId)
    return m ? [{ d, m }] : []
  })
  if (!rows.length) return <p className="py-4 text-ink-2">{t('noMeds', lang)}</p>

  const due = bySlot(rows.filter((r) => r.d.status === 'due' || r.d.status === 'snoozed'))
  const missed = bySlot(rows.filter((r) => r.d.status === 'unconfirmed'))
  const later = rows.filter((r) => r.d.status === 'upcoming')
  const done = rows.filter((r) => r.d.status === 'taken' || r.d.status === 'finished')

  return (
    <div className="space-y-8">
      {tick > 0 && (
        <div aria-hidden key={tick} className="pointer-events-none fixed inset-0 z-30 grid place-items-center">
          <span className="tick-pop grid h-28 w-28 place-items-center rounded-full bg-accent text-6xl font-extrabold text-paper shadow-lg">✓</span>
        </div>
      )}

      {due.map((slot, i) => (
        <NowPanel key={slot[0]!.d.key} slot={slot} lang={lang} filled={i === 0 && primary === 'taken'} onTake={() => take(slot)} />
      ))}

      {missed.length > 0 && (
        <section aria-labelledby="dl-missed">
          <h2 id="dl-missed" className="text-xl font-extrabold">{t('missed', lang)}</h2>
          <p className="text-lg text-ink-2">{t('missedHint', lang)}</p>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {missed.map((slot) => (
              <li key={slot[0]!.d.key} className="flex items-center gap-3 py-3">
                <StatusIcon status="unconfirmed" />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold tabular-nums">{formatTime(slot[0]!.d.time, lang)}</span>
                  {slot.map(({ m }) => <span key={m.id} className="block text-lg text-ink-2">{label(m)}</span>)}
                </span>
                <button
                  onClick={() => take(slot)}
                  aria-label={`${slot.map((r) => label(r.m)).join(', ')} ${formatTime(slot[0]!.d.time, 'en')}: I took it`}
                  className="min-h-14 shrink-0 rounded-xl border-2 border-accent px-4 text-lg font-bold text-accent-2"
                >
                  {t(slot.length > 1 ? 'tookBothEarlier' : 'tookEarlier', lang)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {later.length > 0 && (
        <section aria-labelledby="dl-later">
          <h2 id="dl-later" className="text-xl font-extrabold">{t('laterToday', lang)}</h2>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {later.map(({ d, m }) => (
              <li key={d.key}>
                <button onClick={() => void tapMedicine(m.id)} className="flex w-full items-center gap-4 py-3 text-left">
                  <MedPhoto med={m} className="h-14 w-16 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-ink-2 tabular-nums">{formatTime(d.time, lang)}</span>
                    <span className="line-clamp-2 block text-lg font-bold">{label(m)}</span>
                  </span>
                  <Chevron className="text-ink-2" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <details className="group border-y border-line">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 text-lg font-bold">
            <StatusIcon status="taken" />
            {t('doneCount', lang, { n: done.length })}
            <Chevron className="ml-auto text-ink-2 transition group-open:rotate-90" />
          </summary>
          <ul className="divide-y divide-line border-t border-line">
            {done.map(({ d, m }) => (
              <li key={d.key} className="flex min-h-14 items-center gap-3 py-2">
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

/** The one dose to take now: the time is the headline, the strips are the picture, one button. */
function NowPanel({ slot, lang, filled, onTake }: { slot: Row[]; lang: UiLang; filled: boolean; onTake: () => void }) {
  const first = slot[0]!.d
  const snoozed = slot.every((r) => r.d.status === 'snoozed')
  const takeLabel = slot.length === 1 ? t('taken', lang) : slot.length === 2 ? t('tookBoth', lang) : t('tookAll', lang)
  return (
    <section aria-labelledby={`now-${first.key}`} className="rounded-2xl bg-saffron-soft p-4">
      <h2 id={`now-${first.key}`} className="flex items-center gap-2 text-lg font-bold text-saffron">
        <StatusIcon status="due" />
        {t('takeNow', lang)}
      </h2>
      <p className="mt-1 text-[2.5rem] leading-tight font-extrabold tabular-nums">{formatTime(first.time, lang)}</p>
      {snoozed && <p className="text-lg text-ink-2">{t('st_snoozed', lang)}</p>}
      <div className={`mt-3 grid gap-3 ${slot.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {slot.map(({ d, m }) => (
          <button key={d.key} onClick={() => void tapMedicine(m.id)} className="text-left">
            <MedPhoto med={m} onWhite className={`w-full rounded-xl ${slot.length > 1 ? 'aspect-[4/3]' : 'aspect-[16/9]'}`} />
            <span className="mt-2 line-clamp-2 block text-lg leading-snug font-bold">{label(m)}</span>
            <span className="line-clamp-2 block text-lg leading-snug text-ink-2">{m.dose}, “{m.nicknames[0] ?? m.purpose}”</span>
          </button>
        ))}
      </div>
      <button
        onClick={onTake}
        aria-label={`${slot.map((r) => label(r.m)).join(', ')} ${formatTime(first.time, 'en')}: mark taken`}
        className={`mt-4 min-h-16 w-full rounded-xl text-xl font-extrabold ${filled ? 'bg-accent text-paper shadow-[0_4px_0_0_#0a4635] active:translate-y-0.5 active:shadow-[0_2px_0_0_#0a4635]' : 'border-2 border-accent bg-card text-accent-2'}`}
      >
        <span aria-hidden>✓ </span>{takeLabel}
      </button>
    </section>
  )
}
