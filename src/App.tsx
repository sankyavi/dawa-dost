import { useRef } from 'react'
import { useApp } from './store/store'
import { DemoControls } from './screens/DemoControls'

export function App() {
  const hydrated = useApp((s) => s.hydrated)
  const role = useApp((s) => s.role)
  if (!hydrated) return <div className="p-8 text-center text-ink-2">Loading…</div>
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <Header />
      <main className="flex-1 px-4 pb-8">
        {role === 'patient' ? <p className="py-10 text-center">Patient home</p> : <p className="py-10 text-center">Chemist</p>}
      </main>
      <DemoControls />
    </div>
  )
}

function Header() {
  const role = useApp((s) => s.role)
  const offline = useApp((s) => s.offline)
  const set = useApp((s) => s.set)
  const taps = useRef<number[]>([])
  const onLogo = () => {
    const now = Date.now()
    taps.current = [...taps.current.filter((t) => now - t < 2000), now]
    if (taps.current.length >= 5) {
      taps.current = []
      set({ demoOpen: true })
    }
  }
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/95 px-4 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <button onClick={onLogo} className="flex min-h-14 items-center gap-2 text-left" aria-label="DawaDost">
          <span aria-hidden className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-paper">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><rect x="9.5" y="3" width="5" height="18" rx="1.2"/><rect x="3" y="9.5" width="18" height="5" rx="1.2"/></svg>
          </span>
          <span className="leading-tight">
            <span className="font-display block text-2xl font-extrabold tracking-tight text-accent-2">DawaDost</span>
            <span className="block text-sm text-ink-2">दवादोस्त</span>
          </span>
        </button>
        {offline && <span className="rounded-full bg-saffron-soft px-3 py-1 text-sm font-medium text-ink">Offline mode</span>}
      </div>
      <div role="tablist" aria-label="Role" className="mt-2 grid grid-cols-2 rounded-2xl bg-paper-2 p-1">
        {(['patient', 'chemist'] as const).map((r) => (
          <button
            key={r}
            role="tab"
            aria-selected={role === r}
            onClick={() => set({ role: r })}
            className={`min-h-14 rounded-xl text-lg font-bold transition ${role === r ? 'bg-card text-accent-2 shadow-sm' : 'text-ink-2'}`}
          >
            {r === 'patient' ? 'मरीज़ · Patient' : 'केमिस्ट · Chemist'}
          </button>
        ))}
      </div>
    </header>
  )
}
