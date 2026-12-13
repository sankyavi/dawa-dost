import { DEMO_SCRIPT, FOLLOW_UPS, SCRIPTED_UTTERANCES } from '../conversation/utterances'
import { formatClock } from '../conversation/replyBuilder'
import { go } from '../lib/route'
import { useNow } from '../lib/useNow'
import { jumpDemoTo, loadDemoPatient, resetDemoData, setDemo, shiftDemo, useApp } from '../store/store'
import { finishHandBack, startChemistSession } from '../store/handoff'
import { triggerNextReminder } from '../store/scheduler'

export function DemoControls() {
  const open = useApp((s) => s.demoOpen)
  const demo = useApp((s) => s.demo)
  const sms = useApp((s) => s.sms)
  const config = useApp((s) => s.config)
  const set = useApp((s) => s.set)
  const now = useNow(1000)
  if (!open) return null
  const close = () => {
    set({ demoOpen: false })
    if (location.pathname.startsWith('/demo')) history.replaceState(null, '', '/')
  }
  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-ink/50" onClick={close}>
      <div
        className="mt-auto max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-card p-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] text-lg"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Demo controls"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl font-extrabold">Demo controls</h2>
          <button onClick={close} className="min-h-14 rounded-xl px-4 font-bold text-accent">Close</button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2">
          <button onClick={() => { close(); if (useApp.getState().chemistSession) void finishHandBack(); else go('patient') }} className="min-h-14 rounded-xl border-2 border-accent font-bold text-accent">Patient screen</button>
          <button onClick={() => { close(); if (!useApp.getState().chemistSession) startChemistSession() }} className="min-h-14 rounded-xl bg-accent font-bold text-paper">Chemist screen</button>
        </div>

        <section className="rounded-2xl bg-paper p-4">
          <p className="text-ink-2">Demo time (IST)</p>
          <p className="font-display text-5xl font-extrabold tabular-nums">{formatClock(now, 'en')}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {/* The demo script's stops: scene 4 (7:20), 5 (18:00), 6 (20:30 reminder, 21:30 family text). */}
            {['07:20', '18:00', '20:30', '21:30'].map((t) => (
              <button key={t} onClick={() => jumpDemoTo(t)} className="min-h-14 rounded-xl border-2 border-accent font-bold text-accent">
                Jump to {t}
              </button>
            ))}
            <button onClick={() => shiftDemo(15 * 60_000)} className="min-h-14 rounded-xl border-2 border-accent font-bold text-accent">
              +15 min
            </button>
            <button onClick={() => jumpDemoTo('06:30', 1)} className="min-h-14 rounded-xl border-2 border-accent font-bold text-accent">
              Tomorrow 6:30
            </button>
            <button onClick={() => shiftDemo(86_400_000)} className="min-h-14 rounded-xl border-2 border-accent font-bold text-accent">
              Next day
            </button>
            <button onClick={() => setDemo({ offsetMs: 0 })} className="min-h-14 rounded-xl border-2 border-line font-bold text-ink-2">
              Real time
            </button>
            <button onClick={() => { triggerNextReminder(); close() }} className="min-h-14 rounded-xl bg-accent font-bold text-paper">
              Trigger next reminder
            </button>
          </div>
        </section>

        <section className="mt-4 rounded-2xl bg-paper p-4">
          <label className="flex min-h-14 items-center justify-between gap-3 font-bold">
            Mock speech-to-text
            <input type="checkbox" className="h-7 w-7 accent-[#3d3bb8]" checked={demo.mockStt} onChange={(e) => setDemo({ mockStt: e.target.checked })} />
          </label>
          <label className="flex min-h-14 items-center justify-between gap-3 font-bold">
            Force mock LLM
            <input type="checkbox" className="h-7 w-7 accent-[#3d3bb8]" checked={demo.forceMockLlm} onChange={(e) => setDemo({ forceMockLlm: e.target.checked })} />
          </label>
          <p className="text-base text-ink-2">
            Server providers — STT: <b>{config.stt}</b> · LLM: <b>{config.llm}</b> · SMS: <b>{config.sms}</b>
          </p>
          <label className="mt-3 block font-bold" htmlFor="utt">Next mock utterance</label>
          <select
            id="utt"
            className="mt-1 min-h-14 w-full rounded-xl border-2 border-line bg-card px-3 text-lg"
            value={demo.mockUtterance}
            onChange={(e) => setDemo({ mockUtterance: e.target.value })}
          >
            <option value="">— choose —</option>
            <optgroup label="Team demo script">
              {DEMO_SCRIPT.map((u, i) => (
                <option key={`d${i}`} value={u.text}>{u.scene}. {u.text}</option>
              ))}
            </optgroup>
            <optgroup label="Earlier lines">
              {SCRIPTED_UTTERANCES.map((u) => (
                <option key={u.id} value={u.text}>{u.id}. {u.text}</option>
              ))}
            </optgroup>
            <optgroup label="Follow-ups">
              {FOLLOW_UPS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </optgroup>
          </select>
          <input
            className="mt-2 min-h-14 w-full rounded-xl border-2 border-line bg-card px-3 text-lg"
            placeholder="…or type what the mic should 'hear'"
            value={demo.mockUtterance}
            onChange={(e) => setDemo({ mockUtterance: e.target.value })}
          />
        </section>

        <section className="mt-4 rounded-2xl bg-paper p-4">
          <h3 className="font-bold">Caregiver / chemist phone (SMS log)</h3>
          {sms.length === 0 ? (
            <p className="text-ink-2">No messages yet.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {[...sms].reverse().map((m) => (
                <li key={m.id} className="rounded-xl bg-card p-3 text-base">
                  <p className="font-bold">
                    To {m.toLabel} {m.to && <span className="font-normal text-ink-2">({m.to})</span>} · {m.provider}
                    {m.status === 'failed' && <span className="text-danger"> · failed: {m.error}</span>}
                  </p>
                  <p>{m.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <button
          onClick={() => { loadDemoPatient(); close() }}
          className="mt-4 min-h-14 w-full rounded-xl border-2 border-accent font-bold text-accent"
        >
          Load demo patient (visit 1 verified)
        </button>
        <button
          onClick={() => { resetDemoData(); close() }}
          className="mt-4 min-h-14 w-full rounded-xl border-2 border-danger font-bold text-danger"
        >
          Reset demo data
        </button>
      </div>
    </div>
  )
}
