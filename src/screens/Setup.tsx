import { useState, type ReactNode } from 'react'
import { DEFAULT_ROUTINE } from '../domain/demo'
import { formFromPatient, patientFromForm, setupErrors, type SetupField, type SetupForm } from '../domain/setup'
import { completeSetup, loadDemoPatient, useApp } from '../store/store'
import type { Routine } from '../../shared/types'

const RELATIONS = ['son', 'daughter', 'husband', 'wife', 'grandchild', 'other'] as const
const TIMES: [keyof Routine, string][] = [
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
  ['sleep', 'Sleep'],
]

/** Family setup (G1): done once, by a son or daughter, on the patient's phone. In English. */
export function Setup() {
  const patient = useApp((s) => s.patient)
  const editing = useApp((s) => s.setupDone)
  const set = useApp((s) => s.set)
  const [f, setF] = useState<SetupForm>(() => formFromPatient(patient, DEFAULT_ROUTINE))
  const [touched, setTouched] = useState<Set<SetupField>>(new Set())
  const [tried, setTried] = useState(false)
  const errors = setupErrors(f)
  const ok = Object.keys(errors).length === 0
  const show = (k: SetupField) => (tried || touched.has(k)) && errors[k]
  const touch = (k: SetupField) => setTouched((t) => new Set(t).add(k))
  const upd = (p: Partial<SetupForm>) => setF((x) => ({ ...x, ...p }))

  const [chemistOpen, setChemistOpen] = useState(() => !!(f.chemistName || f.chemistPhone))
  const bad = (k: SetupField) => !!errors[k]
  const done = [!bad('name') && !bad('age'), !bad('familyName') && !bad('familyPhone'), !bad('routine')]

  const inputCls = (k: SetupField) =>
    `min-h-14 w-full rounded-2xl border-[1.5px] bg-card px-4 text-[19px] placeholder:text-ink-3 ${show(k) ? 'border-saffron' : 'border-line-2'}`
  const field = (
    k: Exclude<SetupField, 'routine'>,
    labelText: string,
    opts: { type?: string; inputMode?: 'numeric' | 'tel'; placeholder?: string; autoComplete?: string; narrow?: boolean; prefix?: string } = {},
  ) => (
    <label className="block">
      <span className="text-base font-semibold">{labelText}</span>
      <span className={`mt-1.5 flex items-center ${opts.narrow ? 'w-32' : 'w-full'}`}>
        {opts.prefix && <span aria-hidden className="mr-2 text-[19px] text-ink-2">{opts.prefix}</span>}
        <input
          id={`setup-${k}`}
          value={f[k]}
          type={opts.type ?? 'text'}
          inputMode={opts.inputMode}
          placeholder={opts.placeholder}
          autoComplete={opts.autoComplete ?? 'off'}
          aria-invalid={show(k) ? true : undefined}
          aria-describedby={show(k) ? `setup-${k}-err` : undefined}
          onChange={(e) => upd({ [k]: e.target.value })}
          onBlur={() => touch(k)}
          className={inputCls(k)}
        />
      </span>
      {show(k) && <span id={`setup-${k}-err`} className="mt-1 block text-base font-semibold text-saffron">{errors[k]}</span>}
    </label>
  )
  const chip = (on: boolean) =>
    `min-h-12 rounded-[12px] border-[1.5px] px-4 text-[17px] font-semibold ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line-2 bg-card'}`

  const save = () => {
    setTried(true)
    if (ok) completeSetup(patientFromForm(f, patient))
  }

  return (
    <div className="pb-40">
      <header className="flex flex-col gap-3.5 pt-5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <span aria-hidden className="grid h-10 w-10 place-items-center rounded-[12px] bg-accent text-paper">
              <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            </span>
            <span className="text-xl font-bold">DawaDost</span>
          </span>
          <span className="text-[15px] text-ink-2">About 1 minute</span>
        </div>
        <div className="pt-2">
          <h1 className="text-[28px] leading-tight font-bold">{editing ? 'Family setup' : 'Set up DawaDost for someone you care for'}</h1>
          <p className="mt-2 text-[17px] text-ink-2">You fill this in once, on their phone. Their chemist adds the medicines later.</p>
        </div>
        <div className="flex gap-1.5" aria-hidden>
          {done.map((d, i) => <span key={i} className={`h-1.5 flex-1 rounded ${d ? 'bg-accent' : 'bg-lilac'}`} />)}
        </div>
      </header>

      <Section n={1} title="Who is it for?">
        {field('name', 'Their name', { placeholder: 'e.g. Kamla Devi' })}
        {field('age', 'Age', { inputMode: 'numeric', placeholder: 'e.g. 68', narrow: true })}
        <fieldset>
          <legend className="text-base font-semibold">They speak</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2.5">
            {(['hi', 'en'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={f.language === l} onClick={() => upd({ language: l })} className={`${chip(f.language === l)} min-h-14 text-[19px]`}>
                {l === 'hi' ? <span lang="hi">हिंदी</span> : 'English'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[15px] text-ink-2">DawaDost talks to them in this language.</p>
        </fieldset>
      </Section>

      <Section n={2} title="About you" hint="If they miss a dose or need help, DawaDost texts you.">
        {field('familyName', 'Your name', { placeholder: 'e.g. Rahul', autoComplete: 'name' })}
        <fieldset>
          <legend className="text-base font-semibold">You are their</legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {RELATIONS.map((r) => (
              <button key={r} type="button" aria-pressed={f.relation === r} onClick={() => upd({ relation: r })} className={`${chip(f.relation === r)} capitalize`}>
                {r}
              </button>
            ))}
          </div>
        </fieldset>
        {field('familyPhone', 'Your mobile number', { type: 'tel', inputMode: 'tel', placeholder: '98XXX XXXXX', autoComplete: 'tel', prefix: '+91' })}
      </Section>

      <Section n={3} title="Their day" hint="“Before food” and “after food” reminders follow these times. Tap a time to change it.">
        <div className="grid grid-cols-2 gap-2.5">
          {TIMES.map(([k, l]) => (
            <label key={k} className={`flex flex-col gap-0.5 rounded-[18px] border-[1.5px] bg-paper-2 px-3.5 py-3 ${show('routine') ? 'border-saffron' : 'border-line'}`}>
              <span className="flex items-center gap-2 text-[15px] text-ink-2">{ROUTINE_ICON[k]}{l}</span>
              <input
                type="time"
                value={f.routine[k]}
                onChange={(e) => upd({ routine: { ...f.routine, [k]: e.target.value } })}
                onBlur={() => touch('routine')}
                onClick={(e) => (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.()}
                aria-invalid={show('routine') ? true : undefined}
                className="w-full min-w-0 bg-transparent text-xl font-bold tabular-nums [&::-webkit-calendar-picker-indicator]:hidden"
              />
            </label>
          ))}
        </div>
        {show('routine') && <p className="text-base font-semibold text-saffron">{errors.routine}</p>}
      </Section>

      {chemistOpen ? (
        <Section n={4} title="Their chemist (optional)" hint="Refill requests go here. If you leave it empty, the chemist’s name is taken when they first verify a medicine.">
          {field('chemistName', 'Shop name', { placeholder: 'e.g. Ramesh Medicals' })}
          {field('chemistPhone', 'Shop phone', { type: 'tel', inputMode: 'tel', placeholder: 'optional', prefix: '+91' })}
        </Section>
      ) : (
        <button type="button" onClick={() => setChemistOpen(true)} aria-expanded={false} className="mt-4 flex min-h-16 w-full items-center gap-3 rounded-[20px] border-[1.5px] border-dashed border-line-2 px-[18px] text-left">
          <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-xl font-bold text-accent">+</span>
          <span className="leading-snug">
            <span className="block text-lg font-semibold text-accent">Add their chemist</span>
            <span className="block text-[15px] text-ink-2">Optional. Refill requests go to them.</span>
          </span>
        </button>
      )}

      <p className="mt-4 flex gap-3 rounded-[18px] bg-accent-soft px-4 py-3.5 text-base leading-snug">
        <svg aria-hidden viewBox="0 0 24 24" className="mt-0.5 h-6 w-6 shrink-0 text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
        Their chemist will see only their name, age, language and medicines. Not your number, and not whether they took their doses.
      </p>

      <div className="fixed inset-x-0 bottom-0 z-10 flex justify-center border-t border-line bg-ground/95 backdrop-blur">
        <div className="flex w-full max-w-[480px] flex-col gap-1 px-6 pt-3.5 pb-[max(env(safe-area-inset-bottom),1rem)]">
          <div className="flex gap-2.5">
            {editing && (
              <button type="button" onClick={() => set({ editingSetup: false })} className="min-h-16 flex-1 rounded-[20px] border-[1.5px] border-line-2 bg-card text-lg font-semibold">
                Cancel
              </button>
            )}
            <button type="button" onClick={save} aria-disabled={!ok} className={`min-h-16 flex-[2] rounded-[20px] text-xl font-bold ${ok ? 'bg-accent text-paper' : 'bg-line text-ink-2'}`}>
              Done
            </button>
          </div>
          {!editing && (
            <button type="button" onClick={loadDemoPatient} className="min-h-11 text-base font-medium text-ink-2 underline underline-offset-4">
              Load demo patient instead
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

const ri = 'h-[18px] w-[18px] shrink-0'
const ROUTINE_ICON: Record<keyof Routine, ReactNode> = {
  breakfast: <svg aria-hidden viewBox="0 0 24 24" className={ri} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></svg>,
  lunch: <svg aria-hidden viewBox="0 0 24 24" className={ri} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>,
  dinner: <svg aria-hidden viewBox="0 0 24 24" className={ri} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 16h16M6 16a6 6 0 0112 0M12 7v3" /></svg>,
  sleep: <svg aria-hidden viewBox="0 0 24 24" className={ri} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" /></svg>,
}

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mt-4 flex flex-col gap-4 rounded-[28px] border-[1.5px] border-line bg-card p-5">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-base font-bold text-accent">{n}</span>
        <h2 className="text-[21px] font-bold">{title}</h2>
      </div>
      {hint && <p className="-mt-1 text-base leading-snug text-ink-2">{hint}</p>}
      {children}
    </section>
  )
}
