import { useEffect, useRef, type ReactNode } from 'react'
import { t, useUiLang } from '../i18n/strings'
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

  if (exitAsk && !handoff)
    return (
      <Sheet label="Exit chemist mode?">
        <h2 className="text-3xl font-extrabold">Exit chemist mode?</h2>
        <p className="mt-2 text-xl text-ink-2">You’ll hand the phone back to {name}.</p>
        <Buttons>
          <Primary onClick={requestHandBack}>Exit and hand back</Primary>
          <Secondary onClick={keepChecking}>Stay</Secondary>
        </Buttons>
      </Sheet>
    )
  if (handoff === 'give')
    return (
      <Sheet label={t('giveTitle', ui)}>
        <p lang={ui} className="text-4xl leading-tight font-extrabold">{t('giveTitle', ui)}</p>
        <p lang={ui} className="mt-3 text-xl text-ink-2">{t('giveHint', ui)}</p>
        <Buttons>
          <Primary onClick={startChemistSession} lang="en">I’m the chemist: add medicines</Primary>
          <Secondary onClick={cancelHandoff} lang={ui}>{t('back', ui)}</Secondary>
        </Buttons>
      </Sheet>
    )
  if (handoff === 'unverified')
    return (
      <Sheet label="Cards not verified">
        <h2 className="text-3xl font-extrabold">{drafts} card{drafts === 1 ? '' : 's'} not verified</h2>
        <p className="mt-2 text-xl text-ink-2">The patient won’t hear about {drafts === 1 ? 'it' : 'them'} until someone verifies {drafts === 1 ? 'it' : 'them'}. The card{drafts === 1 ? ' stays' : 's stay'} saved as unverified.</p>
        <Buttons>
          <Primary onClick={keepChecking}>Keep checking</Primary>
          <Secondary onClick={confirmHandBack}>Hand back anyway</Secondary>
        </Buttons>
      </Sheet>
    )
  if (handoff === 'back')
    return (
      <Sheet label={t('backTitle', ui, { name: first })}>
        <p className="text-2xl font-bold text-ink-2">Please hand the phone back to {name}.</p>
        {ui !== 'en' && <p lang={ui} className="mt-4 text-4xl leading-tight font-extrabold">{t('backTitle', ui, { name: first })}</p>}
        <Buttons>
          <Primary onClick={() => void finishHandBack()} lang={ui}>{t('ok', ui)}</Primary>
        </Buttons>
      </Sheet>
    )
  return null
}

function Sheet({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus()
  }, [label])
  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-paper" role="dialog" aria-modal="true" aria-label={label}>
      <div ref={ref} className="flex w-full max-w-[480px] flex-col justify-between p-6 pt-[max(env(safe-area-inset-top),3rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)]">
        {children}
      </div>
    </div>
  )
}

const Buttons = ({ children }: { children: ReactNode }) => <div className="mt-auto grid gap-3 pt-8">{children}</div>

function Primary({ onClick, lang, children }: { onClick: () => void; lang?: string; children: ReactNode }) {
  return (
    <button onClick={onClick} lang={lang} className="min-h-20 w-full rounded-xl bg-accent px-4 text-2xl font-extrabold text-paper shadow-[0_6px_0_0_#0a4635] active:translate-y-1 active:shadow-[0_2px_0_0_#0a4635]">
      {children}
    </button>
  )
}

function Secondary({ onClick, lang, children }: { onClick: () => void; lang?: string; children: ReactNode }) {
  return (
    <button onClick={onClick} lang={lang} className="min-h-16 w-full rounded-xl border-2 border-line bg-card px-4 text-xl font-bold">
      {children}
    </button>
  )
}
