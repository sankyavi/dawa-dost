import { useState } from 'react'
import { SubTabs } from '../components/SubTabs'
import { MedPhoto } from '../components/MedPhoto'
import { MedicineEditor } from '../components/MedicineEditor'
import { VerifiedBadge } from '../components/StatusChip'
import { formatTime, label, verifierText } from '../conversation/replyBuilder'
import { useBlobUrl } from '../lib/useBlobUrl'
import { discardDraft, extractFromImage, updateDraft, verifyAndSave } from '../store/chemist'
import { requestHandBack, touchChemist } from '../store/handoff'
import { WARNING_LABEL } from '../domain/chemist'
import { courseEnd, courseFinished } from '../domain/schedule'
import { formatShortDate, istAt } from '../domain/time'
import { useNow } from '../lib/useNow'
import { useApp } from '../store/store'
import type { Medicine } from '../../shared/types'
import type { SampleRx } from '../domain/demo'

export function Chemist() {
  const tab = useApp((s) => s.chemistTab)
  const set = useApp((s) => s.set)
  const [toast, setToast] = useState('')
  const onVerified = (m: Medicine) => {
    setToast(`✓ ${label(m)} verified by ${verifierText(m, 'en')}, ${formatShortDate(m.verifiedBy!.at)}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  return (
    <div className="pb-10" onPointerDown={touchChemist} onKeyDown={touchChemist}>
      <PatientContext />
      <SubTabs
        value={tab}
        onChange={(v) => set({ chemistTab: v })}
        options={[
          ['upload', 'Prescription'],
          ['record', 'Records'],
        ]}
      />
      {toast && (
        <p role="status" className="rise mt-3 rounded-2xl bg-accent px-4 py-3 text-lg font-bold text-paper">
          {toast}
        </p>
      )}
      {tab === 'upload' ? <Upload onVerified={onVerified} /> : <Records onVerified={onVerified} />}
      {/* Not fixed: each card's Verify bar is sticky at the bottom. Exit in the header is always there. */}
      <div className="mt-8 border-t border-line pt-4">
        <button onClick={requestHandBack} className="min-h-16 w-full rounded-xl bg-accent text-xl font-extrabold text-paper md:ml-auto md:block md:w-80">
          Done: hand back
        </button>
      </div>
    </div>
  )
}

const LANG_NAME: Record<string, string> = { hi: 'Hindi', en: 'English', kn: 'Kannada', ta: 'Tamil', te: 'Telugu' }
const FOOD_EN: Record<Medicine['food'], string> = { before: 'before food', after: 'after food', with: 'with food', any: 'food: any' }

/**
 * What the chemist may see (G4): her name, age, language and the medicines on record.
 * Never her family's contact, her conversations, the SMS log or whether she took her doses.
 */
function PatientContext() {
  const p = useApp((s) => s.patient)
  const medicines = useApp((s) => s.medicines)
  const now = useNow(60_000)
  const onRecord = medicines.filter((m) => m.status === 'verified')
  return (
    <section aria-label="Patient" className="mt-3 rounded-2xl border-2 border-line bg-card p-4">
      <p className="text-2xl font-extrabold">
        {p.name}{p.age ? `, ${p.age}` : ''} <span className="text-lg font-bold text-ink-2">· speaks {LANG_NAME[p.language] ?? p.language}</span>
      </p>
      <h2 className="mt-3 text-base font-bold text-ink-2">On record</h2>
      {onRecord.length === 0 ? (
        <p className="text-lg">No medicines yet.</p>
      ) : (
        <ul className="mt-1 grid gap-1 md:grid-cols-2">
          {onRecord.map((m) => (
            <li key={m.id} className="text-lg">
              <b>{label(m)}</b>{' '}
              <span className="text-ink-2">
                · {m.schedule.map((t) => formatTime(t, 'en')).join(', ')} · {m.food === 'before' && m.mealGapMin ? `empty stomach, ${m.mealGapMin} min before the meal` : FOOD_EN[m.food]}
                {m.warnings?.map((w) => ` · ${WARNING_LABEL[w]}`)}
                {m.separateFrom?.map((r) => ` · ${r.hours} h apart from ${r.name}`)}
                {courseEnd(m) && m.durationDays! <= 14 && ` · ${m.durationDays} days, ${courseFinished(m, now) ? 'finished' : 'until'} ${formatShortDate(new Date(istAt(courseEnd(m)!, '12:00')).toISOString())}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Upload({ onVerified }: { onVerified: (m: Medicine) => void }) {
  const drafts = useApp((s) => s.drafts)
  const [rxKey, setRxKey] = useState<string>()
  const [state, setState] = useState<'idle' | 'reading' | 'error'>('idle')
  const rxUrl = useBlobUrl(rxKey)

  const run = async (file: Blob, sample?: SampleRx) => {
    setState('reading')
    try {
      setRxKey(await extractFromImage(file, sample))
      setState('idle')
    } catch (e) {
      console.warn('[DawaDost] extraction failed', e)
      setState('error')
    }
  }
  const useSample = async (v: SampleRx) => run(await (await fetch(`/demo/prescription-${v}.jpg`)).blob(), v)

  return (
    // Tablets: the prescription stays on the left while the cards are checked on the right.
    <div className="mt-4 space-y-4 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-start md:gap-6 md:space-y-0">
      <div className="space-y-4 md:sticky md:top-20">
      <section className="rounded-2xl border-2 border-line bg-card p-4">
        <h2 className="font-display text-2xl font-extrabold">Prescription → cards</h2>
        <p className="text-lg text-ink-2">Photograph the prescription. DawaDost reads it into cards marked <b>Unverified</b>. Check each one, then verify.</p>
        <div className="mt-3 grid grid-cols-1 gap-2">
          <label className="grid min-h-16 cursor-pointer place-items-center rounded-2xl bg-accent text-xl font-extrabold text-paper">
            📷 Take / upload photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void run(f)
                e.target.value = ''
              }}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => void useSample('visit1')} className="min-h-14 rounded-2xl border-2 border-accent px-2 font-bold text-accent-2">
              Sample: visit 1
            </button>
            <button onClick={() => void useSample('visit2')} className="min-h-14 rounded-2xl border-2 border-accent px-2 font-bold text-accent-2">
              Sample: visit 2
            </button>
          </div>
        </div>
        {state === 'reading' && <p className="mt-3 font-bold" aria-live="polite">Reading prescription…</p>}
        {state === 'error' && <p className="mt-3 font-bold text-saffron">Couldn’t read that photo. Try again in better light.</p>}
        {rxUrl && <img src={rxUrl} alt="Uploaded prescription" className="mt-3 max-h-64 w-full rounded-xl border border-line object-contain" />}
      </section>

      {drafts.length > 0 && (
        <p className="rounded-[20px] border-[1.5px] border-dashed border-saffron bg-saffron-soft p-3 text-lg">
          <b>{drafts.length} unverified card{drafts.length > 1 ? 's' : ''}.</b> The patient can’t ask about these until they’re verified. Amber fields were unclear on the prescription.
        </p>
      )}
      </div>
      <div className="space-y-4">
      {drafts.map((d) => (
        <MedicineEditor
          key={d.draftId}
          initial={d}
          linked={!!d.linkedMedicineId}
          onChange={updateDraft}
          onDiscard={() => discardDraft(d.draftId)}
          onVerify={(card, role, name) => onVerified(verifyAndSave(card, role, name))}
        />
      ))}
      </div>
    </div>
  )
}

function Records({ onVerified }: { onVerified: (m: Medicine) => void }) {
  const medicines = useApp((s) => s.medicines)
  const [open, setOpen] = useState<string>()
  return (
    <div className="mt-4 space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
      <p className="text-lg text-ink-2 md:col-span-2">Add a strip photo or voice note to any medicine. Saving re-verifies it under your name.</p>
      {medicines.map((m) =>
        open === m.id ? (
          <div key={m.id} className="md:col-span-2">
          <MedicineEditor
            initial={m}
            verifyLabel="Save & verify"
            onDiscard={() => setOpen(undefined)}
            onVerify={(card, role, name) => {
              onVerified(verifyAndSave(card, role, name))
              setOpen(undefined)
            }}
          />
          </div>
        ) : (
          <button key={m.id} onClick={() => setOpen(m.id)} className="flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 border-line bg-card text-left">
            <MedPhoto med={m} className="h-20 w-24 shrink-0" />
            <span className="min-w-0 flex-1 py-2 pr-2">
              <span className="line-clamp-2 block text-xl font-bold">{label(m)}</span>
              <VerifiedBadge verified={m.status === 'verified'} by={m.verifiedBy ? `${verifierText(m, 'en')}, ${formatShortDate(m.verifiedBy.at)}` : undefined} />
              <span className="block text-base text-ink-2">{m.recordingTranscript ? '🎙 voice note saved' : 'no voice note'} · tap to edit</span>
            </span>
          </button>
        ),
      )}
    </div>
  )
}
