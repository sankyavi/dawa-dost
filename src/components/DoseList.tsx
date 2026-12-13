import { useEffect, useMemo, useState } from 'react'
import type { DoseEvent, Medicine } from '../../shared/types'
import { doseText, foodText, formatTime, label, purposeWali } from '../conversation/replyBuilder'
import { todayDoses } from '../domain/schedule'
import { bi, t, useUiLang, type UiLang } from '../i18n/strings'
import { buzz } from '../lib/haptics'
import { useNow } from '../lib/useNow'
import { markDosesTaken, tapMedicine, undoDoseTaken } from '../store/conversation'
import { useApp } from '../store/store'
import { MedPhoto } from './MedPhoto'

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

const SLOT_KEY = { morning: 'slot_morning', afternoon: 'slot_afternoon', evening: 'slot_evening', night: 'slot_night' } as const

const Tick = ({ className = '' }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

/** Status in words and colour, never colour alone (design system). */
function Chip({ status, lang }: { status: DoseEvent['status']; lang: UiLang }) {
  const tone =
    status === 'taken' ? 'bg-ok-soft text-ok'
    : status === 'unconfirmed' ? 'bg-saffron-soft text-saffron'
    : status === 'due' || status === 'snoozed' ? 'bg-accent text-paper'
    : status === 'finished' ? 'bg-paper-2 text-ink-2'
    : 'bg-accent-soft text-accent'
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-[15px] leading-tight font-semibold whitespace-nowrap ${tone}`}>{bi(`st_${status}`, lang)}</span>
}

/**
 * Home (design screen 1): the dose to take now as one indigo card, then today's doses by time,
 * each row saying its status in words. The progress line counts every dose today.
 */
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

  const isDue = (r: Row) => r.d.status === 'due' || r.d.status === 'snoozed'
  const now = bySlot(rows.filter(isDue))[0]
  const rest = rows.filter((r) => !now?.includes(r))
  const taken = rows.filter((r) => r.d.status === 'taken').length
  const anyMissed = rows.some((r) => r.d.status === 'unconfirmed')

  return (
    <div>
      {tick > 0 && (
        <div aria-hidden key={tick} className="pointer-events-none fixed inset-0 z-30 grid place-items-center">
          <span className="tick-pop grid h-28 w-28 place-items-center rounded-full bg-ok text-paper shadow-lg"><Tick className="h-14 w-14" /></span>
        </div>
      )}

      {now && <NowCard slot={now} lang={lang} filled={primary === 'taken'} onTake={() => take(now)} />}

      {rest.length > 0 && (
        <section aria-labelledby="dl-today" className="mt-7">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="dl-today" className="text-[22px] font-bold">{t('todayMeds', lang)}</h2>
            <span className="text-base text-ink-2">{bi('progress', lang, { k: taken, n: rows.length })}</span>
          </div>
          <div className="mt-2.5 h-2 rounded bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={rows.length} aria-valuenow={taken} aria-label={t('progress', lang, { k: taken, n: rows.length })}>
            <div className="h-2 rounded bg-ok" style={{ width: `${(taken / rows.length) * 100}%` }} />
          </div>
          {anyMissed && <p className="mt-3 rounded-2xl bg-saffron-soft px-4 py-3 text-lg text-ink">{t('missedHint', lang)}</p>}

          {bySlot(rest).map((slot) => (
            <SlotGroup key={slot[0]!.d.time} slot={slot} lang={lang} onTake={take} />
          ))}
        </section>
      )}
    </div>
  )
}

/** One time of day: its heading, then a row per status (doses taken together share a row). */
function SlotGroup({ slot, lang, onTake }: { slot: Row[]; lang: UiLang; onTake: (rows: Row[]) => void }) {
  const first = slot[0]!.d
  const heading = `${formatTime(first.time, lang)} · ${t(SLOT_KEY[first.slot], 'en')}`
  // Upcoming doses stay one row each, so a tap asks about that medicine; the rest group by status.
  const groups: Row[][] = []
  for (const r of slot) {
    const g = r.d.status !== 'upcoming' && groups.find((x) => x[0]!.d.status === r.d.status)
    if (g) g.push(r)
    else groups.push([r])
  }
  return (
    <div className="mt-[18px]">
      <h3 className="text-base font-semibold text-ink-2 tabular-nums">{heading}</h3>
      {groups.map((g) => (
        <DoseRow key={g[0]!.d.key} rows={g} lang={lang} onTake={() => onTake(g)} />
      ))}
    </div>
  )
}

function DoseRow({ rows, lang, onTake }: { rows: Row[]; lang: UiLang; onTake: () => void }) {
  const { d, m } = rows[0]!
  const names = rows.map((r) => label(r.m)).join(', ')
  const what = rows.map((r) => purposeWali(r.m, lang)).join(', ')
  const icon =
    d.status === 'taken' ? (
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-ok-soft text-ok"><Tick className="h-6 w-6" /></span>
    ) : (
      <MedPhoto med={m} onWhite className="h-11 w-11 shrink-0 overflow-hidden rounded-[14px]" />
    )
  const inner = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-[19px] leading-snug font-bold">{names}</span>
        <span className="line-clamp-1 block text-base text-ink-2">{what}</span>
      </span>
      <Chip status={d.status} lang={lang} />
    </>
  )
  const box = 'mt-2 rounded-[20px] bg-card px-4 py-3.5'
  if (d.status === 'upcoming')
    return (
      <button onClick={() => void tapMedicine(m.id)} className={`${box} flex w-full items-center gap-3.5 text-left`}>
        {inner}
      </button>
    )
  return (
    <div className={box}>
      <div className="flex items-center gap-3.5">{inner}</div>
      {d.status === 'unconfirmed' && (
        <button
          onClick={onTake}
          aria-label={`${names} ${formatTime(d.time, 'en')}: I took it`}
          className="mt-3 min-h-14 w-full rounded-[18px] border-[1.5px] border-line-2 bg-card text-lg font-semibold"
        >
          {bi(rows.length > 1 ? 'tookBothEarlier' : 'tookEarlier', lang)}
        </button>
      )}
      {d.status === 'taken' && (
        <div className="mt-1 flex justify-end">
          {rows.map((r) => (
            <button
              key={r.d.key}
              onClick={() => undoDoseTaken(r.d.key, r.m.id)}
              aria-label={`${label(r.m)} ${formatTime(r.d.time, 'en')}: undo taken`}
              className="min-h-11 px-2 text-base font-semibold text-accent underline underline-offset-4"
            >
              <span aria-hidden>↺ </span>{t('undo', lang)}{rows.length > 1 ? ` · ${label(r.m)}` : ''}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** The dose to take now: indigo card, the strip picture, its facts as chips, one white button. */
function NowCard({ slot, lang, filled, onTake }: { slot: Row[]; lang: UiLang; filled: boolean; onTake: () => void }) {
  const first = slot[0]!.d
  const snoozed = slot.every((r) => r.d.status === 'snoozed')
  const takeKey = slot.length === 1 ? 'taken' : slot.length === 2 ? 'tookBoth' : 'tookAll'
  const takeLabel = lang === 'en' ? t(takeKey, 'en') : `${t(takeKey, 'hi')} · ${slot.length === 1 ? 'I took it' : t(takeKey, 'en')}`
  return (
    <section aria-labelledby={`now-${first.key}`} className="mt-[18px] flex flex-col gap-4 rounded-[28px] bg-accent p-[22px] text-paper">
      <div className="flex items-center justify-between gap-3">
        <h2 id={`now-${first.key}`} className="rounded-full bg-white/15 px-3 py-1.5 text-base font-semibold">{bi('takeNow', lang)}</h2>
        <span className="text-lg font-semibold tabular-nums">{formatTime(first.time, lang)}</span>
      </div>
      {snoozed && <p className="-mt-2 text-lg opacity-90">{t('st_snoozed', lang)}</p>}
      {slot.map(({ d, m }) => (
        <div key={d.key} className="flex flex-col gap-3">
          <button onClick={() => void tapMedicine(m.id)} className="flex items-center gap-4 text-left">
            <MedPhoto med={m} onWhite className="h-20 w-[104px] shrink-0 overflow-hidden rounded-[18px] bg-accent-soft" />
            <span className="min-w-0">
              <span className="line-clamp-2 block text-2xl leading-tight font-bold">{label(m)}</span>
              <span className="line-clamp-2 block text-lg leading-normal opacity-90">
                {purposeWali(m, lang)}{m.appearance.strip ? ` · ${m.appearance.strip}` : ''}
              </span>
            </span>
          </button>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-[14px] bg-white/15 px-3 py-2 text-[17px] font-semibold">{doseText(m.dose, lang)}</span>
            <span className="rounded-[14px] bg-white/15 px-3 py-2 text-[17px] font-semibold">{foodText(m, lang)}</span>
            {d.courseDay && <span className="rounded-[14px] bg-white/15 px-3 py-2 text-[17px] font-semibold">{t('courseDay', lang, { day: d.courseDay.day, of: d.courseDay.of })}</span>}
          </div>
        </div>
      ))}
      <button
        onClick={onTake}
        aria-label={`${slot.map((r) => label(r.m)).join(', ')} ${formatTime(first.time, 'en')}: mark taken`}
        className={`flex min-h-16 w-full items-center justify-center gap-2.5 rounded-[20px] text-btn font-bold ${filled ? 'bg-paper text-accent active:scale-[0.98]' : 'border-2 border-paper/80 text-paper'}`}
      >
        <Tick className="h-6 w-6" />
        {takeLabel}
      </button>
    </section>
  )
}
