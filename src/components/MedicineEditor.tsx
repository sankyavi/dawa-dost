import { useId, useState } from 'react'
import type { Food, Medicine, ReviewableField, TimeOfDay, VerifierRole, Warning } from '../../shared/types'
import { WARNING_LABEL, canVerify, withGapReview } from '../domain/chemist'
import { formatTime } from '../conversation/replyBuilder'
import { deriveSchedule, slotsOf } from '../domain/schedule'
import { useApp } from '../store/store'
import { savePhoto } from '../store/chemist'
import { MedPhoto } from './MedPhoto'
import { VerifiedBadge } from './StatusChip'
import { VoiceNote } from './VoiceNote'

const TIMES: [TimeOfDay, string][] = [
  ['morning', 'Morning'],
  ['afternoon', 'Afternoon'],
  ['evening', 'Evening / dinner'],
  ['night', 'Night'],
]
const FOODS: [Food, string][] = [
  ['after', 'After food'],
  ['before', 'Empty stomach / before food'],
  ['with', 'With food'],
  ['any', 'Any time'],
]
const ROLES: [VerifierRole, string][] = [
  ['chemist', 'Chemist'],
  ['doctor', 'Doctor'],
  ['caregiver', 'Caregiver'],
]

const FIELD_NAME: Record<ReviewableField, string> = {
  name: 'Name', strength: 'Strength', dose: 'Dose', times: 'Times', food: 'Food', mealGap: 'Minutes before meal', durationDays: 'Duration', purpose: 'Purpose',
}

let lastVerifier: { role: VerifierRole; name: string } = { role: 'chemist', name: '' }

interface Props<T extends Medicine> {
  initial: T
  linked?: boolean
  onChange?: (card: T) => void
  onVerify: (card: T, role: VerifierRole, name: string) => void
  onDiscard?: () => void
  verifyLabel?: string
}

export function MedicineEditor<T extends Medicine>({ initial, linked, onChange, onVerify, onDiscard, verifyLabel = 'Verify' }: Props<T>) {
  const [card, setCard] = useState<T>(initial)
  const [role, setRole] = useState<VerifierRole>(lastVerifier.role)
  const routine = useApp((s) => s.patient.routine)
  const chemistOnRecord = useApp((s) => s.patient.chemist.name)
  const drafts = useApp((s) => s.drafts)
  const medicines = useApp((s) => s.medicines)
  // The name typed on any card, else the chemist on record (filled at the first Verify, A3).
  const [typedName, setName] = useState<string | undefined>(lastVerifier.name || undefined)
  const name = typedName ?? (role === 'chemist' ? chemistOnRecord : '')
  const [tried, setTried] = useState(false)
  const others = [...drafts, ...medicines].filter((m, i, all) => m.id !== card.id && m.name.trim() && all.findIndex((x) => x.name === m.name) === i)
  const [apartWith, setApartWith] = useState('')
  const [apartHours, setApartHours] = useState('4')

  const update = (patch: Partial<Medicine>, clears?: ReviewableField) => {
    const merged = { ...card, ...patch }
    const review = clears ? (card.needsReview ?? []).filter((f) => f !== clears) : (card.needsReview ?? [])
    const next = { ...merged, schedule: deriveSchedule(merged, routine), needsReview: withGapReview(review, merged) } as T
    setCard(next)
    onChange?.(next)
  }
  const toggleWarning = (w: Warning) => {
    const has = card.warnings?.includes(w)
    update({ warnings: has ? card.warnings!.filter((x) => x !== w) : [...(card.warnings ?? []), w] })
  }
  // Rules naming this medicine from the other card show here too (I4); they're edited on that card.
  const apartFromOthers = others.flatMap((o) => (o.separateFrom ?? []).filter((r) => r.name.trim().toLowerCase() === card.name.trim().toLowerCase()).map((r) => ({ name: o.name, hours: r.hours })))
  const review = (f: ReviewableField) => card.needsReview?.includes(f)
  const fieldCls = (f?: ReviewableField) =>
    `mt-1.5 min-h-[52px] w-full rounded-[14px] border-[1.5px] px-3.5 text-lg ${f && review(f) ? 'border-dashed border-saffron bg-saffron-soft' : 'border-line bg-card'}`
  const check = canVerify(card, name)
  // The time a slot gives: its exact time if set, else from the routine (what the patient will hear).
  const at = (t: TimeOfDay) => card.clock?.[t] ?? deriveSchedule({ ...card, times: [t], clock: {} }, routine)[0] ?? ''
  const patientFirst = useApp((s) => s.patient.name.split(' ')[0] || 'The patient')
  const pill = (on: boolean) => `min-h-11 rounded-full px-3.5 text-base font-semibold ${on ? 'bg-accent text-paper' : 'border-[1.5px] border-line bg-card'}`
  const uid = useId()
  const hintId = `verify-hint-${uid}`
  const fid = (k: ReviewableField | 'verifier') => `${uid}-${k}`
  // What still blocks Verify, each linked to its field. Red (unclear) fields come first, in form order.
  const ORDER: ReviewableField[] = ['name', 'strength', 'dose', 'durationDays', 'times', 'food', 'mealGap', 'purpose']
  const missing: { label: string; field: ReviewableField | 'verifier' }[] = [
    ...ORDER.filter(review).map((f) => ({ label: `${FIELD_NAME[f]} unclear`, field: f })),
    ...([['name', card.name], ['strength', card.strength], ['dose', card.dose], ['purpose', card.purpose]] as const)
      .filter(([f, v]) => !v.trim() && !review(f))
      .map(([f]) => ({ label: `${FIELD_NAME[f]} missing`, field: f })),
    ...(!card.times.length && !review('times') ? [{ label: 'Pick a time', field: 'times' as const }] : []),
    ...(!name.trim() ? [{ label: 'Your name', field: 'verifier' as const }] : []),
  ]
  const focusField = (k: ReviewableField | 'verifier') => {
    const el = document.getElementById(fid(k))
    el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    el?.focus({ preventScroll: true })
  }

  const text = (label: string, key: 'name' | 'strength' | 'dose' | 'purpose', placeholder = '') => (
    <label className="block">
      <span className="text-base font-bold">{label}</span>
      {review(key) && <span className="ml-2 text-base font-bold text-saffron">⚠ unclear — check</span>}
      <input id={fid(key)} aria-invalid={review(key) || undefined} value={card[key]} placeholder={placeholder} onChange={(e) => update({ [key]: e.target.value }, key)} className={fieldCls(key)} />
    </label>
  )

  return (
    <article className="rounded-[28px] border-[1.5px] border-line bg-card p-5">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-2xl font-bold">{card.name || 'New medicine'} {card.strength}</h3>
          {linked && <p className="text-base text-ink-2">Updates the existing record on verify</p>}
        </div>
        <VerifiedBadge verified={card.status === 'verified'} />
      </header>

      <div className="mt-3 grid grid-cols-3 gap-2.5">
        <div className="col-span-2">{text('Medicine', 'name')}</div>
        {text('Strength', 'strength', '500mg')}
        <div className="col-span-3">{text('Dose each time', 'dose', '1 tablet')}</div>
      </div>

      <fieldset className={`mt-4 rounded-2xl ${review('times') ? 'border-[1.5px] border-dashed border-saffron bg-saffron-soft p-2' : ''}`}>
        <legend className="text-base font-bold">When {review('times') && <span className="text-saffron">⚠ unclear — check</span>}</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {TIMES.map(([t, lbl], i) => {
            const on = card.times.includes(t)
            return (
              <button
                key={t}
                id={i === 0 ? fid('times') : undefined}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const times = on ? card.times.filter((x) => x !== t) : [...card.times, t]
                  const clock = { ...card.clock }
                  if (on) delete clock[t]
                  update({ times, clock }, 'times')
                }}
                className={`min-h-14 rounded-2xl px-2 py-1.5 text-[17px] leading-tight font-semibold ${on ? 'bg-accent text-paper' : 'border-[1.5px] border-line bg-card'}`}
              >
                {on ? '✓ ' : ''}{lbl}
                <span className={`block text-sm font-normal tabular-nums ${on ? '' : 'text-ink-2'}`}>{formatTime(at(t), 'en')}</span>
              </button>
            )
          })}
        </div>
        {card.times.length > 0 && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            {slotsOf(card).map((t, i) => {
              const fixed = card.clock?.[t]
              return (
                <label key={t} className="block rounded-xl bg-paper-2 p-2">
                  <span className="text-sm font-bold">{TIMES.find((x) => x[0] === t)![1]} at</span>
                  <input
                    type="time"
                    value={card.schedule[i] ?? ''}
                    onChange={(e) => e.target.value && update({ clock: { ...card.clock, [t]: e.target.value } })}
                    className="mt-1 min-h-12 w-full rounded-lg border-2 border-line bg-card px-2 text-lg"
                  />
                  <span className="mt-1 block text-sm text-ink-2">
                    {fixed ? (
                      <button type="button" className="font-bold text-accent-2 underline" onClick={() => { const c = { ...card.clock }; delete c[t]; update({ clock: c }) }}>
                        Exact time · use routine instead
                      </button>
                    ) : routine ? 'From the meal times' : 'Standard time'}
                  </span>
                </label>
              )
            })}
          </div>
        )}
      </fieldset>

      <fieldset className={`mt-4 rounded-2xl ${review('food') ? 'border-[1.5px] border-dashed border-saffron bg-saffron-soft p-2' : ''}`}>
        <legend className="text-[17px] font-bold">Food {review('food') && <span className="text-base text-saffron">⚠ unclear on prescription — confirm</span>}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {FOODS.map(([f, l], i) => (
            <button key={f} id={i === 0 ? fid('food') : undefined} type="button" aria-pressed={card.food === f} onClick={() => update({ food: f }, 'food')} className={pill(card.food === f)}>
              {card.food === f ? '✓ ' : ''}{l}
            </button>
          ))}
        </div>
      </fieldset>
      {card.food === 'before' && (
        <label className="mt-3 block">
          <span className="text-base font-bold">Minutes before the meal</span>
          {review('mealGap') && <span className="ml-2 text-base font-bold text-saffron">⚠ say how long</span>}
          <input
            id={fid('mealGap')}
            inputMode="numeric"
            aria-invalid={review('mealGap') || undefined}
            value={card.mealGapMin ?? ''}
            placeholder="30"
            onChange={(e) => update({ mealGapMin: Number(e.target.value.replace(/\D/g, '')) || undefined }, 'mealGap')}
            className={fieldCls('mealGap')}
          />
        </label>
      )}

      <fieldset className={`mt-4 rounded-2xl ${review('durationDays') ? 'border-[1.5px] border-dashed border-saffron bg-saffron-soft p-2' : ''}`}>
        <legend className="text-[17px] font-bold">Course {review('durationDays') && <span className="text-base text-saffron">⚠ unclear — check</span>}</legend>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {([5, 15, 30, undefined] as const).map((d) => {
            const on = card.durationDays === d
            return (
              <button key={d ?? 'ongoing'} type="button" aria-pressed={on} onClick={() => update({ durationDays: d }, 'durationDays')} className={pill(on)}>
                {on ? '✓ ' : ''}{d ? `${d} days` : 'Ongoing'}
              </button>
            )
          })}
          <label className="flex items-center gap-2 text-base font-semibold text-ink-2">
            or
            <input
              id={fid('durationDays')}
              aria-invalid={review('durationDays') || undefined}
              aria-label="Days of the course"
              inputMode="numeric"
              value={card.durationDays ?? ''}
              placeholder="—"
              onChange={(e) => update({ durationDays: e.target.value ? Number(e.target.value.replace(/\D/g, '')) || undefined : undefined }, 'durationDays')}
              className="min-h-11 w-16 rounded-[12px] border-[1.5px] border-line bg-card text-center text-lg text-ink"
            />
            days
          </label>
        </div>
      </fieldset>

      <fieldset className="mt-4">
        <legend className="text-[17px] font-bold">Warnings <span className="font-normal text-ink-2">· the patient hears these as noted by you</span></legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {(Object.keys(WARNING_LABEL) as Warning[]).map((w) => {
            const on = !!card.warnings?.includes(w)
            return (
              <button key={w} type="button" aria-pressed={on} onClick={() => toggleWarning(w)} className={pill(on)}>
                {on ? '✓ ' : '+ '}{WARNING_LABEL[w]}
              </button>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="mt-3">
        <legend className="text-base font-bold">Keep apart from</legend>
        {[...(card.separateFrom ?? []).map((r) => ({ ...r, own: true })), ...apartFromOthers.map((r) => ({ ...r, own: false }))].length === 0 && (
          <p className="text-base text-ink-2">No rule.</p>
        )}
        <ul className="mt-1 space-y-1">
          {(card.separateFrom ?? []).map((r) => (
            <li key={`own-${r.name}`} className="flex items-center justify-between gap-2 rounded-xl bg-paper-2 px-3 py-2">
              <span>{r.name}, {r.hours} hours apart</span>
              <button type="button" aria-label={`Remove the rule for ${r.name}`} onClick={() => update({ separateFrom: card.separateFrom!.filter((x) => x.name !== r.name) })} className="min-h-11 min-w-11 rounded-lg border-2 border-line font-bold">×</button>
            </li>
          ))}
          {apartFromOthers.map((r) => (
            <li key={`other-${r.name}`} className="rounded-xl bg-paper-2 px-3 py-2">{r.name}, {r.hours} hours apart <span className="text-ink-2">(set on {r.name})</span></li>
          ))}
        </ul>
        {others.length > 0 && (
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_4rem_auto] gap-2">
            <select value={apartWith} onChange={(e) => setApartWith(e.target.value)} aria-label="Medicine to keep apart from" className="min-h-12 min-w-0 rounded-[14px] border-[1.5px] border-line bg-card px-2">
              <option value="">Choose a medicine…</option>
              {others.map((o) => <option key={o.id} value={o.name}>{o.name} {o.strength}</option>)}
            </select>
            <input value={apartHours} inputMode="numeric" onChange={(e) => setApartHours(e.target.value.replace(/\D/g, ''))} aria-label="Hours apart" className="min-h-12 rounded-[14px] border-[1.5px] border-line bg-card px-2 text-center" />
            <button
              type="button"
              disabled={!apartWith || !Number(apartHours)}
              onClick={() => {
                const rest = (card.separateFrom ?? []).filter((x) => x.name !== apartWith)
                update({ separateFrom: [...rest, { name: apartWith, hours: Math.min(12, Number(apartHours)) }] })
                setApartWith('')
              }}
              className="min-h-12 rounded-xl border-2 border-accent px-3 font-bold text-accent-2 disabled:opacity-50"
            >
              Add
            </button>
          </div>
        )}
      </fieldset>

      <div className="mt-3 grid grid-cols-1 gap-3">
        {text('Purpose (what it is for)', 'purpose', 'sugar, blood pressure…')}
        <label className="block">
          <span className="text-base font-bold">What {patientFirst} calls it <span className="font-normal text-ink-2">(comma-separated)</span></span>
          <input
            value={card.nicknames.join(', ')}
            onChange={(e) => update({ nicknames: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
            placeholder="sugar wali goli"
            className={fieldCls()}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-base font-bold">Tablet look</span>
            <input value={card.appearance.tablet} onChange={(e) => update({ appearance: { ...card.appearance, tablet: e.target.value } })} placeholder="white round" className={fieldCls()} />
          </label>
          <label className="block">
            <span className="text-base font-bold">Strip look</span>
            <input value={card.appearance.strip} onChange={(e) => update({ appearance: { ...card.appearance, strip: e.target.value } })} placeholder="red strip" className={fieldCls()} />
          </label>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <MedPhoto med={card} className="h-20 w-28 shrink-0 rounded-xl border border-line" />
        <label className="grid min-h-14 flex-1 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-accent px-2 text-center font-bold text-accent-2">
          📷 Photo of the strip, so {patientFirst} knows it
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) update({ photo: await savePhoto(f) })
              e.target.value = ''
            }}
          />
        </label>
      </div>

      <div className="mt-3">
        <VoiceNote card={card} onApply={(next) => { setCard(next as T); onChange?.(next as T) }} />
        {card.recordingTranscript && (
          <p className="mt-2 rounded-xl bg-accent-soft p-2 text-base">
            <span className="font-bold">Saved note{card.recording ? '' : ' (no audio — read aloud as sample)'}:</span> {card.recordingTranscript}
          </p>
        )}
      </div>

      {/* Sticky while the card is on screen, so what's still missing is always in view (U10). */}
      <section className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-5 rounded-b-[28px] border-t border-line bg-card p-4" aria-label="Verification">
        <p className="font-bold">Verify this card <span className="font-normal text-ink-2">· only verified medicines are ever answered</span></p>
        <div className="mt-2 grid grid-cols-[auto_1fr] gap-2">
          <select value={role} onChange={(e) => setRole(e.target.value as VerifierRole)} className="min-h-14 rounded-[14px] border-[1.5px] border-line bg-card px-2 text-lg" aria-label="Verifier role">
            {ROLES.map(([r, l]) => (
              <option key={r} value={r}>{l}</option>
            ))}
          </select>
          <input id={fid('verifier')} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name, e.g. Ramesh" className="min-h-14 min-w-0 rounded-[14px] border-[1.5px] border-line bg-card px-3 text-lg" aria-label="Verifier name" />
        </div>
        {/* Always say why Verify is unavailable; turns red (and is announced) once they try anyway. */}
        {!check.ok && (
          <div id={hintId} className={`mt-2 text-base ${tried ? 'text-saffron' : 'text-ink-2'}`} role={tried ? 'alert' : undefined}>
            <p className="font-bold">Still to check:</p>
            {missing.length ? (
              <ul className="mt-1 flex flex-wrap gap-2">
                {missing.map((m) => (
                  <li key={m.label}>
                    <button
                      type="button"
                      onClick={() => focusField(m.field)}
                      className={`min-h-11 rounded-xl border-2 px-3 font-bold ${m.label.endsWith('unclear') ? 'border-saffron bg-saffron-soft text-saffron' : 'border-line bg-card text-ink'}`}
                    >
                      {m.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="list-disc pl-6">{check.problems.map((p) => <li key={p}>{p}</li>)}</ul>
            )}
          </div>
        )}
        <div className="mt-2 flex gap-2">
          <button
            onClick={() => {
              setTried(true)
              if (!check.ok) return
              lastVerifier = { role, name: name.trim() }
              onVerify(card, role, name)
            }}
            aria-disabled={!check.ok}
            aria-describedby={check.ok ? undefined : hintId}
            className={`min-h-[60px] flex-1 rounded-[18px] text-[19px] font-bold ${check.ok ? 'bg-accent text-paper' : 'bg-line text-ink-2'}`}
          >
            ✓ {verifyLabel} as {ROLES.find((r) => r[0] === role)![1]}{name.trim() ? ` ${name.trim().split(' ')[0]}` : ''}
          </button>
          {onDiscard && (
            <button onClick={onDiscard} className="min-h-[60px] rounded-[18px] border-[1.5px] border-line-2 px-4 font-semibold">Discard</button>
          )}
        </div>
        {card.status !== 'verified' && <p className="mt-2 text-center text-sm text-ink-2">{patientFirst} hears nothing about this medicine until you verify it.</p>}
      </section>
    </article>
  )
}
