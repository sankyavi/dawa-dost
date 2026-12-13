import { useState, type ReactNode } from 'react'
import { LogoMark } from '../components/LogoMark'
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

  const field = (k: Exclude<SetupField, 'routine'>, labelText: string, opts: { type?: string; inputMode?: 'numeric' | 'tel'; placeholder?: string; autoComplete?: string } = {}) => (
    <label className="block">
      <span className="text-base font-bold">{labelText}</span>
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
        className={`mt-1 min-h-14 w-full rounded-xl border-2 bg-card px-3 text-lg ${show(k) ? 'border-danger' : 'border-line'}`}
      />
      {show(k) && <span id={`setup-${k}-err`} className="mt-1 block text-base font-bold text-danger-2">{errors[k]}</span>}
    </label>
  )

  const save = () => {
    setTried(true)
    if (ok) completeSetup(patientFromForm(f, patient))
  }

  return (
    <div className="pb-28">
      <div className="flex items-center gap-3 pt-6">
        <LogoMark className="h-12 w-12 rounded-xl" />
        <h1 className="text-3xl leading-tight font-extrabold">{editing ? 'Family setup' : 'Set up DawaDost for someone you care for'}</h1>
      </div>
      <p className="mt-2 text-lg text-ink-2">About a minute. Their chemist adds the medicines later, on this phone.</p>

      <Section title="Who is it for?">
        {field('name', 'Name', { placeholder: 'e.g. Kamla Devi' })}
        {field('age', 'Age', { inputMode: 'numeric', placeholder: 'e.g. 68' })}
        <fieldset>
          <legend className="text-base font-bold">Language</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(['hi', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={f.language === l}
                onClick={() => upd({ language: l })}
                className={`min-h-14 rounded-xl border-2 text-lg font-bold ${f.language === l ? 'border-accent bg-accent-soft text-accent-2' : 'border-line bg-card'}`}
              >
                {l === 'hi' ? <span lang="hi">हिंदी</span> : 'English'}
              </button>
            ))}
          </div>
        </fieldset>
      </Section>

      <Section title="You" hint="DawaDost texts you about a missed dose, or if they may need help.">
        {field('familyName', 'Your name', { placeholder: 'e.g. Rahul', autoComplete: 'name' })}
        <label className="block">
          <span className="text-base font-bold">You are their</span>
          <select value={f.relation} onChange={(e) => upd({ relation: e.target.value })} className="mt-1 min-h-14 w-full rounded-xl border-2 border-line bg-card px-3 text-lg">
            {RELATIONS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </label>
        {field('familyPhone', 'Your mobile number', { type: 'tel', inputMode: 'tel', placeholder: '98XXXXXXXX', autoComplete: 'tel' })}
      </Section>

      <Section title="Daily routine" hint="Reminders before or after food follow these times.">
        <div className="grid grid-cols-2 gap-3">
          {TIMES.map(([k, l]) => (
            <label key={k} className="block">
              <span className="text-base font-bold">{l}</span>
              <input
                type="time"
                value={f.routine[k]}
                onChange={(e) => upd({ routine: { ...f.routine, [k]: e.target.value } })}
                onBlur={() => touch('routine')}
                aria-invalid={show('routine') ? true : undefined}
                className={`mt-1 min-h-14 w-full rounded-xl border-2 bg-card px-3 text-lg ${show('routine') ? 'border-danger' : 'border-line'}`}
              />
            </label>
          ))}
        </div>
        {show('routine') && <p className="text-base font-bold text-danger-2">{errors.routine}</p>}
      </Section>

      <Section title="Chemist (optional)" hint="Refill requests go here. If you leave it empty, the chemist’s name is taken when they first verify a medicine.">
        {field('chemistName', 'Shop name', { placeholder: 'e.g. Ramesh Medicals' })}
        {field('chemistPhone', 'Shop phone', { type: 'tel', inputMode: 'tel', placeholder: 'optional' })}
      </Section>

      {!editing && (
        <p className="mt-6 text-center">
          <button type="button" onClick={loadDemoPatient} className="min-h-12 text-base font-bold text-ink-2 underline underline-offset-4">
            Load demo patient instead
          </button>
        </p>
      )}

      <div className="fixed inset-x-0 bottom-0 z-10 flex justify-center border-t border-line bg-paper/95 backdrop-blur">
        <div className="flex w-full max-w-[480px] gap-2 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
          {editing && (
            <button type="button" onClick={() => set({ editingSetup: false })} className="min-h-16 flex-1 rounded-xl border-2 border-line text-xl font-bold">
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={save}
            aria-disabled={!ok}
            className={`min-h-16 flex-[2] rounded-xl text-xl font-extrabold ${ok ? 'bg-accent text-paper' : 'bg-paper-2 text-ink-2'}`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mt-6 space-y-3 rounded-2xl border-2 border-line bg-card p-4">
      <h2 className="text-xl font-extrabold">{title}</h2>
      {hint && <p className="-mt-2 text-base text-ink-2">{hint}</p>}
      {children}
    </section>
  )
}
