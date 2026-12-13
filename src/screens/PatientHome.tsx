import { useEffect, useRef, useState } from 'react'
import { MicButton } from '../components/MicButton'
import { Chevron, DoseList, usePrimary } from '../components/DoseList'
import { HeardLine, ReplyBubble } from '../components/ReplyBubble'
import { TypeBox } from '../components/TypeBox'
import { DISCLAIMER, useT } from '../i18n/strings'
import { go } from '../lib/route'
import { startHandoff } from '../store/handoff'
import { useApp, type TextScale } from '../store/store'

export function PatientHome() {
  const name = useApp((s) => s.patient.name)
  const showFallback = useApp((s) => !!s.lastReply?.showFallback)
  const empty = useApp((s) => !s.medicines.some((m) => m.status === 'verified'))
  const tr = useT()
  const primary = usePrimary()
  const [about, setAbout] = useState(false)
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
    <div className="flex min-h-full flex-col">
      <h1 className="pt-4 text-3xl font-extrabold">{tr('hello', { name: name.split(' ')[0] ?? name })}</h1>

      <div ref={answerRef} className="mt-4 space-y-4 empty:mt-0">
        <HeardLine />
        <ReplyBubble />
      </div>

      {empty ? (
        // G2: nothing verified yet. One big button, and the words to say what it is for.
        <div className="mt-8 rounded-2xl bg-paper-2 p-5">
          <p className="text-xl">{tr('emptyHome')}</p>
          <button onClick={startHandoff} className="mt-4 min-h-20 w-full rounded-xl bg-accent text-2xl font-extrabold text-paper shadow-[0_6px_0_0_#0a4635] active:translate-y-1 active:shadow-[0_2px_0_0_#0a4635]">
            {tr('newRx')}
          </button>
        </div>
      ) : (
        <div className="mt-8">
          <DoseList />
          <button onClick={startHandoff} className="mt-6 min-h-14 w-full rounded-xl border-2 border-accent text-lg font-bold text-accent-2">
            {tr('newRx')}
          </button>
        </div>
      )}

      <div className="mt-8 mb-2 flex items-center justify-between gap-2">
        {empty ? (
          <span />
        ) : (
          <button onClick={() => go('patient', 'history')} className="min-h-12 text-lg font-bold text-accent-2">
            {tr('allMeds')} <Chevron className="inline align-[-3px]" />
          </button>
        )}
        <button onClick={() => setAbout((v) => !v)} aria-expanded={about} aria-label={tr('settings')} className="grid h-12 w-12 place-items-center rounded-full border-2 border-line text-xl font-extrabold text-ink-2">
          i
        </button>
      </div>
      {about && (
        <div className="rise mb-2 rounded-2xl bg-paper-2 p-4">
          <p className="font-bold" id="text-size">{tr('textSize')}</p>
          <div role="group" aria-labelledby="text-size" className="mt-2 grid grid-cols-3 gap-2">
            {(['A', 'A+', 'A++'] as const).map((l, i) => (
              <button
                key={l}
                onClick={() => set({ textScale: i as TextScale })}
                aria-pressed={textScale === i}
                className={`min-h-14 rounded-xl border-2 font-extrabold ${textScale === i ? 'border-accent bg-accent-soft text-accent-2' : 'border-line bg-card'}`}
                style={{ fontSize: `${1.1 + i * 0.2}rem` }}
              >
                {l}
              </button>
            ))}
          </div>
          <button onClick={() => set({ editingSetup: true })} className="mt-4 min-h-14 w-full rounded-xl border-2 border-line font-bold">
            {tr('editSetup')}
          </button>
          <p className="mt-4 text-base text-ink-2">
            <span lang="hi" className="block">{DISCLAIMER.hi}</span>
            <span lang="en" className="mt-1 block">{DISCLAIMER.en}</span>
          </p>
        </div>
      )}

      {/* Primary action, docked at the bottom */}
      <div ref={dockRef} className="sticky bottom-0 z-10 -mx-4 mt-2 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.5rem)] backdrop-blur">
        <MicButton quiet={empty || primary !== 'mic'} />
        <div className="mt-1">
          <TypeBox autoOpen={showFallback} />
        </div>
      </div>
    </div>
  )
}
