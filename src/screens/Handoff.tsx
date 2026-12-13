import { useEffect, useRef, type ReactNode } from 'react'
import type { Medicine, TimeOfDay } from '../../shared/types'
import { foodText, label } from '../conversation/replyBuilder'
import { bi, t, useUiLang } from '../i18n/strings'
import { cancelHandoff, confirmHandBack, finishHandBack, keepChecking, requestHandBack, startChemistSession } from '../store/handoff'
import { useApp } from '../store/store'

/**
 * The phone changes hands (G3, G13). Patient-facing lines are in her language; the chemist's are in
 * English. Each screen is a full-page dialog with one obvious button for the person holding the phone.
 */
export function Handoff() {
  const handoff = useApp((s) => s.handoff)
  const exitAsk = useApp((s) => s.exitAsk)
  const drafts = useApp((s) => s.drafts.length)
  const name = useApp((s) => s.patient.name)
  const ui = useUiLang()
  const first = name.split(' ')[0] || name
  const family = useApp((s) => s.patient.caregiver.name)
  const chemistName = useApp((s) => s.patient.chemist.name)
  const verifiedIds = useApp((s) => s.chemistSession?.verifiedIds)
  const medicines = useApp((s) => s.medicines)
  const added = [...new Set(verifiedIds ?? [])].map((id) => medicines.find((m) => m.id === id)).filter((m): m is Medicine => m?.status === 'verified')

  if (exitAsk && !handoff)
    return (
      <Sheet label="Exit chemist mode?">
        <h2 className="text-[26px] leading-snug font-bold">Exit chemist mode?</h2>
        <p className="mt-2 text-lg text-ink-2">You’ll hand the phone back to {name}.</p>
        <Buttons>
          <Primary onClick={requestHandBack}>Exit and hand back</Primary>
          <Secondary onClick={keepChecking}>Stay</Secondary>
        </Buttons>
      </Sheet>
    )
  if (handoff === 'give')
    return (
      <Sheet label={t('giveTitle', ui)} tint>
        <div className="flex items-center justify-between">
          <button onClick={cancelHandoff} aria-label={bi('back', ui)} className="grid h-12 w-12 place-items-center rounded-full bg-card">
            <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <span className="rounded-full bg-card px-3 py-1.5 text-[15px] font-semibold">{bi('newRxChip', ui)}</span>
        </div>
        <div className="mt-2 flex flex-col items-center gap-5 text-center">
          <HandOver />
          <div>
            <h2 lang={ui} className="text-title font-bold">{t('giveTitle', ui)}</h2>
            {ui !== 'en' && <p className="mt-1 text-lg text-ink-2">{t('giveTitle', 'en')}</p>}
          </div>
          <p lang={ui} className="max-w-[320px] text-xl">{t('giveHint', ui)}</p>
          <div className="flex w-full gap-3 rounded-[20px] bg-card px-4 py-3.5 text-left">
            <Lock />
            <span>
              <span lang={ui} className="block text-lg font-semibold">{t('privacy', ui)}</span>
              <span className="block text-[15px] leading-snug text-ink-2">
                {ui === 'en' ? '' : `${t('privacy', 'en')} `}{t('privacyMore', 'en', { family: family || 'your family' })}
              </span>
            </span>
          </div>
        </div>
        <div className="mt-auto flex flex-col gap-2.5 rounded-[28px] bg-card p-[18px]">
          <span className="text-center text-sm font-semibold tracking-[0.04em] text-ink-2 uppercase">For the chemist</span>
          <Primary onClick={startChemistSession} lang="en">I’m the chemist: add medicines</Primary>
          <button onClick={cancelHandoff} className="min-h-14 rounded-[20px] border-[1.5px] border-line-2 text-lg font-semibold text-accent">
            {ui === 'en' ? 'Back' : <><span lang="hi">{t('back', 'hi')}</span><span className="font-normal text-ink-2"> · Back</span></>}
          </button>
        </div>
      </Sheet>
    )
  if (handoff === 'unverified')
    return (
      <Sheet label="Cards not verified">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-saffron-soft text-saffron">
          <svg aria-hidden viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.5v.5" /></svg>
        </span>
        <h2 className="mt-3 text-[26px] leading-snug font-bold">{drafts} card{drafts === 1 ? '' : 's'} not verified</h2>
        <p className="mt-2 text-lg text-ink-2">The patient won’t hear about {drafts === 1 ? 'it' : 'them'} until someone verifies {drafts === 1 ? 'it' : 'them'}. The card{drafts === 1 ? ' stays' : 's stay'} saved as unverified.</p>
        <Buttons>
          <Primary onClick={keepChecking}>Keep checking</Primary>
          <Secondary onClick={confirmHandBack}>Hand back anyway</Secondary>
        </Buttons>
      </Sheet>
    )
  if (handoff === 'back')
    return (
      <Sheet label={t('backTitle', ui, { name: first })}>
        <span className="grid h-16 w-16 place-items-center rounded-full bg-ok-soft text-ok">
          <svg aria-hidden viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <h2 className="mt-3 text-[26px] leading-snug font-bold">
          {added.length ? `${added.length} medicine${added.length === 1 ? '' : 's'} verified` : 'No new medicines verified'}
        </h2>
        <p className="mt-1 text-[17px] text-ink-2">
          {added.length ? `Check ${added.length === 1 ? 'it' : 'them'} against the prescription once more, then hand the phone back.` : `Hand the phone back to ${name}.`}
        </p>
        {added.length > 0 && (
          <ul className="mt-5 divide-y divide-line rounded-[22px] border-[1.5px] border-line bg-card">
            {added.map((m) => (
              <li key={m.id} className="px-4 py-3.5">
                <p className="text-lg font-bold">{label(m)}</p>
                <p className="text-[15px] text-ink-2">{summary(m)}</p>
              </li>
            ))}
          </ul>
        )}
        {added.length > 0 && chemistName && (
          <p className="mt-4 rounded-[18px] bg-accent-soft px-4 py-3.5 text-base">Refill requests will come to <b>{chemistName}</b>.</p>
        )}
        <div className="mt-auto grid gap-1.5 pt-8">
          <button data-primary onClick={() => void finishHandBack()} className="flex min-h-16 w-full flex-col items-center justify-center rounded-[20px] bg-accent px-4 py-2 leading-tight text-paper active:scale-[0.98]">
            <span lang={ui} className="text-xl font-bold">{t('backTo', ui, { name: first })}</span>
            {ui !== 'en' && <span className="text-[15px] opacity-90">{t('backTo', 'en', { name: `${first} ji` })}</span>}
          </button>
          <button onClick={keepChecking} className="min-h-12 text-[17px] font-semibold text-accent">+ Add another medicine</button>
        </div>
      </Sheet>
    )
  return null
}

/** The chemist's check line: "1 tablet · morning and evening · after food · 30 days". */
function summary(m: Medicine): string {
  const when = m.times.map((x) => SLOT_EN[x]).join(' and ')
  const days = m.durationDays ? `${m.durationDays} day${m.durationDays === 1 ? '' : 's'}` : 'ongoing'
  return [m.dose, when, foodText(m, 'en'), days].join(' · ')
}
const SLOT_EN: Record<TimeOfDay, string> = { morning: 'morning', afternoon: 'afternoon', evening: 'evening', night: 'night' }

const HandOver = () => (
  <svg aria-hidden viewBox="0 0 240 160" className="h-40 w-60">
    <circle cx="120" cy="80" r="76" fill="var(--color-lilac)" />
    <path d="M28 116c14-6 26-8 40-6l22 4" fill="none" stroke="var(--color-accent)" strokeWidth="4" strokeLinecap="round" />
    <path d="M212 116c-14-6-26-8-40-6l-22 4" fill="none" stroke="var(--color-accent)" strokeWidth="4" strokeLinecap="round" />
    <rect x="98" y="34" width="44" height="80" rx="10" fill="#fff" stroke="var(--color-accent)" strokeWidth="4" />
    <rect x="106" y="46" width="28" height="12" rx="4" fill="var(--color-accent)" />
    <rect x="106" y="64" width="28" height="6" rx="3" fill="var(--color-lilac)" />
    <rect x="106" y="76" width="20" height="6" rx="3" fill="var(--color-lilac)" />
    <path d="M66 54c10-10 22-14 30-14" fill="none" stroke="var(--color-ink-2)" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 7" />
    <path d="M144 40c10 0 22 4 30 14" fill="none" stroke="var(--color-ink-2)" strokeWidth="3" strokeLinecap="round" strokeDasharray="2 7" />
    <path d="M168 46l7 9-11 1" fill="none" stroke="var(--color-ink-2)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
const Lock = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="mt-0.5 h-6 w-6 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
)

function Sheet({ label, children, tint = false }: { label: string; children: ReactNode; tint?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    (ref.current?.querySelector<HTMLElement>('[data-primary]') ?? ref.current?.querySelector<HTMLElement>('button'))?.focus()
  }, [label])
  return (
    <div className={`fixed inset-0 z-40 flex justify-center ${tint ? 'bg-accent-soft' : 'bg-ground'}`} role="dialog" aria-modal="true" aria-label={label}>
      <div ref={ref} className="flex w-full max-w-[480px] flex-col overflow-y-auto p-6 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]">
        {children}
      </div>
    </div>
  )
}

const Buttons = ({ children }: { children: ReactNode }) => <div className="mt-auto grid gap-3 pt-8">{children}</div>

function Primary({ onClick, lang, children }: { onClick: () => void; lang?: string; children: ReactNode }) {
  return (
    <button data-primary onClick={onClick} lang={lang} className="min-h-16 w-full rounded-[20px] bg-accent px-4 text-xl font-bold text-paper active:scale-[0.98]">
      {children}
    </button>
  )
}

function Secondary({ onClick, lang, children }: { onClick: () => void; lang?: string; children: ReactNode }) {
  return (
    <button onClick={onClick} lang={lang} className="min-h-14 w-full rounded-[20px] border-[1.5px] border-line-2 bg-card px-4 text-lg font-semibold">
      {children}
    </button>
  )
}
