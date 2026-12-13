import { Suspense, lazy, useEffect, useRef } from 'react'
import { LogoMark } from './components/LogoMark'
import { useApp } from './store/store'
import { PatientHome } from './screens/PatientHome'
import { EmergencyPanel } from './screens/EmergencyPanel'
import { ReminderCard } from './screens/ReminderCard'
import { StartGate } from './components/StartGate'
import { Handoff } from './screens/Handoff'
import { Setup } from './screens/Setup'
import { requestHandBack } from './store/handoff'
import { formatClock } from './conversation/replyBuilder'
import { useT, useUiLang } from './i18n/strings'
import { go } from './lib/route'
import { useNow } from './lib/useNow'

const DemoControls = lazy(() => import('./screens/DemoControls').then((m) => ({ default: m.DemoControls })))
const Chemist = lazy(() => import('./screens/Chemist').then((m) => ({ default: m.Chemist })))
const History = lazy(() => import('./screens/History').then((m) => ({ default: m.History })))

export function App() {
  const hydrated = useApp((s) => s.hydrated)
  const role = useApp((s) => s.role)
  const demoOpen = useApp((s) => s.demoOpen)
  const lang = useApp((s) => s.patient.language)
  const textScale = useApp((s) => s.textScale)
  const needsSetup = useApp((s) => !s.setupDone || !!s.editingSetup)
  // Full-screen overlays (emergency, reminder) are modal: the app behind them can't be reached by keyboard or screen reader.
  const overlay = useApp((s) => !!s.emergency || !!s.reminder || !!s.handoff || !!s.exitAsk)
  // The patient's language on the root, so Indic line height and fonts apply (U5).
  useEffect(() => {
    document.documentElement.lang = role === 'chemist' ? 'en' : lang
  }, [lang, role])
  useEffect(() => {
    document.documentElement.style.fontSize = ['100%', '112.5%', '125%'][textScale]!
  }, [textScale])
  if (!hydrated) return <div className="p-8 text-center text-ink-2">Loading…</div>
  // G1: the family sets the phone up first (or reopens setup from the "i" panel).
  if (needsSetup && role === 'patient')
    return (
      <div className="mx-auto min-h-dvh max-w-[480px] px-4">
        <Setup />
        {demoOpen ? (
          <Suspense fallback={null}>
            <DemoControls />
          </Suspense>
        ) : null}
      </div>
    )
  return (
    <div className={`mx-auto flex min-h-dvh flex-col ${role === 'chemist' ? 'max-w-5xl' : 'max-w-[480px]'}`}>
      <Header inert={overlay} />
      <main inert={overlay} className="flex flex-1 flex-col px-4">{role === 'patient' ? (
          <Patient />
        ) : (
          <Suspense fallback={<p className="py-8 text-center text-ink-2">Loading…</p>}>
            <Chemist />
          </Suspense>
        )}</main>
      <ReminderCard />
      <EmergencyPanel />
      <Handoff />
      <StartGate />
      {demoOpen ? (
        <Suspense fallback={null}>
          <DemoControls />
        </Suspense>
      ) : null}
    </div>
  )
}

function Patient() {
  const tab = useApp((s) => s.patientTab)
  const tr = useT()
  if (tab === 'home') return <PatientHome />
  return (
    <div className="pb-8">
      <button onClick={() => go('patient', 'home')} className="mt-2 min-h-12 font-bold text-accent-2">
        <span aria-hidden>← </span>{tr('back')}
      </button>
      <Suspense fallback={<p className="py-8 text-center text-ink-2">Loading…</p>}>
        <History />
      </Suspense>
    </div>
  )
}

function Header({ inert }: { inert: boolean }) {
  const role = useApp((s) => s.role)
  const offline = useApp((s) => s.offline)
  const voiceDown = useApp((s) => s.sttError === 'auth' || s.sttError === 'server')
  const language = useApp((s) => s.patient.language)
  const set = useApp((s) => s.set)
  const tr = useT()
  const ui = useUiLang()
  const now = useNow(15000)
  const taps = useRef<number[]>([])
  // Tapping the logo/name always goes to the patient's Home screen (from Chemist, History, anywhere).
  // Five quick taps still open the Demo controls.
  const onLogo = () => {
    go('patient', 'home') // does nothing in chemist mode: leaving goes through the hand-back screen
    const t = Date.now()
    taps.current = [...taps.current.filter((x) => t - x < 2000), t]
    if (taps.current.length >= 5) {
      taps.current = []
      set({ demoOpen: true })
    }
  }
  const switchLang = () => {
    const p = useApp.getState().patient
    set({ patient: { ...p, language: language === 'en' ? 'hi' : 'en' }, conv: { ...useApp.getState().conv, lang: undefined } })
  }
  return (
    <header inert={inert} className="sticky top-0 z-20 border-b border-line bg-paper/95 px-4 pt-[max(env(safe-area-inset-top),0.25rem)] pb-1 backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <button onClick={onLogo} className="flex min-h-12 items-center gap-2 text-left" aria-label="DawaDost — Home">
          <LogoMark className="h-9 w-9" />
          <span className="text-2xl font-extrabold tracking-tight text-accent-2">DawaDost</span>
        </button>
        <div className="flex items-center gap-2">
          {role === 'chemist' ? (
            <>
              <span className="rounded-full bg-accent-soft px-3 py-1 text-base font-bold text-accent-2">Chemist mode</span>
              <button onClick={requestHandBack} className="min-h-12 rounded-xl border-2 border-line px-4 text-base font-bold">
                Exit
              </button>
            </>
          ) : (
            <>
              <button onClick={switchLang} aria-label={tr('switchLangLabel')} lang={ui === 'hi' ? 'en' : 'hi'} className="min-h-12 rounded-xl border-2 border-line px-3 text-base font-bold">
                {tr('switchLang')}
              </button>
              <time className="text-base font-bold text-ink-2 tabular-nums">{formatClock(now, ui)}</time>
            </>
          )}
        </div>
      </div>
      {(voiceDown || offline) && (
        <div className="flex flex-wrap gap-2 pb-1">
          {voiceDown && <span className="rounded-full bg-saffron-soft px-3 py-0.5 text-base font-bold text-ink">{tr('voiceDown')}</span>}
          {offline && <span className="rounded-full bg-saffron-soft px-3 py-0.5 text-base font-medium text-ink">{tr('offline')}</span>}
        </div>
      )}
    </header>
  )
}
