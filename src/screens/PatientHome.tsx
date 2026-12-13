import { useEffect, useRef } from 'react'
import { MicButton } from '../components/MicButton'
import { Chevron, DoseList, usePrimary } from '../components/DoseList'
import { HeardLine, ReplyBubble } from '../components/ReplyBubble'
import { TypeBox } from '../components/TypeBox'
import { DISCLAIMER, bi, t, useT, useUiLang } from '../i18n/strings'
import { formatClock } from '../conversation/replyBuilder'
import { formatDay, istHour } from '../domain/time'
import { useNow } from '../lib/useNow'
import { go } from '../lib/route'
import { startHandoff } from '../store/handoff'
import { useApp, type TextScale } from '../store/store'

export function PatientHome() {
  const name = useApp((s) => s.patient.name)
  const showFallback = useApp((s) => !!s.lastReply?.showFallback)
  const empty = useApp((s) => !s.medicines.some((m) => m.status === 'verified'))
  const tr = useT()
  const primary = usePrimary()
  const settingsOpen = useApp((s) => !!s.settingsOpen)
  const ui = useUiLang()
  const now = useNow(15000)
  const first = name.split(' ')[0] ?? name
  const greetKey = greeting(now)
  const textScale = useApp((s) => s.textScale)
  const set = useApp((s) => s.set)
  const lastReply = useApp((s) => s.lastReply)
  const answerRef = useRef<HTMLDivElement>(null)

  const dockRef = useRef<HTMLDivElement>(null)

  // Fit each new answer between the sticky header and the mic bar. If it is too tall to fit,
  // keep its buttons in view when it asks for a tap (Yes / No, which medicine); otherwise its text.
  useEffect(() => {
    const el = answerRef.current
    if (!lastReply || !el) return
    const t = setTimeout(() => {
      const a = el.getBoundingClientRect()
      const top = (document.querySelector('header')?.getBoundingClientRect().bottom ?? 0) + 8
      const bottom = (dockRef.current?.getBoundingClientRect().top ?? innerHeight) - 8
      const wantsTap = !!lastReply.yesNo || !!lastReply.choices?.length
      let dy = 0
      const taps = el.querySelectorAll('[data-tap]')
      const tapBottom = taps.length ? taps[taps.length - 1]!.getBoundingClientRect().bottom : a.bottom
      if (a.height > bottom - top) dy = wantsTap ? tapBottom - bottom : a.top - top
      else if (a.bottom > bottom) dy = a.bottom - bottom
      else if (a.top < top) dy = a.top - top
      if (dy) scrollBy({ top: dy, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }, 260) // after the answer's 0.25 s rise animation, so it is measured where it lands
    return () => clearTimeout(t)
  }, [lastReply])

  return (
    <div className="flex flex-1 flex-col">
      {settingsOpen && (
        <div className="rise mt-3 rounded-[28px] border border-line bg-card p-5">
          <p className="font-bold" id="text-size">{bi('textSize', ui)}</p>
          <div role="group" aria-labelledby="text-size" className="mt-2 grid grid-cols-3 gap-2">
            {(['A', 'A+', 'A++'] as const).map((l, i) => (
              <button
                key={l}
                onClick={() => set({ textScale: i as TextScale })}
                aria-pressed={textScale === i}
                className={`min-h-14 rounded-[12px] border-[1.5px] font-bold ${textScale === i ? 'border-accent bg-accent-soft text-accent' : 'border-line-2 bg-card'}`}
                style={{ fontSize: `${1.1 + i * 0.2}rem` }}
              >
                {l}
              </button>
            ))}
          </div>
          <button onClick={() => set({ editingSetup: true, settingsOpen: false })} className="mt-4 min-h-14 w-full rounded-[18px] border-[1.5px] border-line-2 font-semibold">
            {tr('editSetup')}
          </button>
          <p className="mt-4 text-base text-ink-2">
            <span lang="hi" className="block">{DISCLAIMER.hi}</span>
            <span lang="en" className="mt-1 block">{DISCLAIMER.en}</span>
          </p>
          <button onClick={() => set({ settingsOpen: false })} className="mt-3 min-h-12 w-full font-semibold text-accent underline underline-offset-4">
            {bi('close', ui)}
          </button>
        </div>
      )}

      <section className="pt-4">
        <h1 className="text-[30px] leading-snug font-bold">{ui === 'en' ? `${t(greetKey, 'en')}, ${first}` : tr('hello', { name: first })}</h1>
        <p className="mt-0.5 text-[17px] text-ink-2">
          {ui === 'en' ? '' : `${t(greetKey, 'en')}, ${first} ji · `}
          {formatDay(now)} · <time className="tabular-nums">{formatClock(now, ui)}</time>
        </p>
      </section>

      <div ref={answerRef} className="mt-4 space-y-4 empty:mt-0">
        <HeardLine />
        <ReplyBubble />
      </div>

      {empty ? (
        // G2: nothing verified yet. One big button, and the words to say what it is for.
        <div className="mt-6 rounded-[28px] bg-card p-5">
          <p className="text-xl">{tr('emptyHome')}</p>
          <button onClick={startHandoff} className="mt-4 min-h-16 w-full rounded-[20px] bg-accent text-btn font-bold text-paper active:scale-[0.98]">
            {tr('newRx')}
          </button>
        </div>
      ) : (
        <DoseList />
      )}

      {!empty && (
        <button onClick={startHandoff} className="mt-5 flex items-center gap-3.5 rounded-[24px] border-[1.5px] border-dashed border-line-2 px-[18px] py-3.5 text-left">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
            <svg aria-hidden viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M12.5 11v6M9.5 14h6" /></svg>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[19px] leading-snug font-bold">{tr('newRxQ')}</span>
            <span className="block text-[15px] text-ink-2">{ui === 'en' ? tr('newRxSub') : `${t('newRxQ', 'en')} ${t('newRxSub', 'en')}`}</span>
          </span>
          <Chevron className="text-ink-2" />
        </button>
      )}

      <div className="mt-4 mb-12 flex justify-center">
        <TypeBox autoOpen={showFallback} />
      </div>

      {/* The bottom bar (design screen 1): Today, the mic in the middle, All medicines. */}
      <nav ref={dockRef} aria-label="Main" className="sticky bottom-0 z-10 -mx-4 mt-auto flex items-end justify-between gap-1 rounded-t-[28px] border-t border-line bg-card px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
        <button aria-current="page" className="flex min-h-14 min-w-16 shrink-0 flex-col whitespace-nowrap items-center gap-0.5 text-[15px] font-semibold text-accent">
          <svg aria-hidden viewBox="0 0 24 24" className="h-[26px] w-[26px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /></svg>
          {bi('navToday', ui)}
        </button>
        <MicButton dock quiet={empty || primary !== 'mic'} />
        <button onClick={() => go('patient', 'history')} disabled={empty} className="flex min-h-14 min-w-16 shrink-0 flex-col whitespace-nowrap items-center gap-0.5 text-[15px] font-semibold text-ink-2 disabled:opacity-40">
          <svg aria-hidden viewBox="0 0 24 24" className="h-[26px] w-[26px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8 9h8M8 13h8M8 17h5" /></svg>
          {bi('navAll', ui)}
        </button>
      </nav>
    </div>
  )
}

/** By the hour in India: before noon, before 5 pm, then evening. */
function greeting(now: number): 'greet_morning' | 'greet_afternoon' | 'greet_evening' {
  const h = istHour(now)
  return h < 12 ? 'greet_morning' : h < 17 ? 'greet_afternoon' : 'greet_evening'
}
