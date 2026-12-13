import { useState } from 'react'
import type { Medicine } from '../../shared/types'
import { startRecording, stopRecording } from '../audio/recorder'
import { applyChanges, diffMedicine, type DiffField, type FieldChange } from '../domain/chemist'
import { putBlob } from '../lib/blobs'
import { useBlobUrl } from '../lib/useBlobUrl'
import { useRealStt } from '../providers'
import { SAMPLE_CHEMIST_NOTES, sampleNoteFor } from '../providers/llm/mock'
import { mergeNote, transcribeNote } from '../store/chemist'
import { getApp } from '../store/store'
import { Waveform } from './Waveform'

const FIELD_LABEL: Record<DiffField, string> = {
  strength: 'Strength', dose: 'Dose', times: 'Times', clock: 'Time', food: 'Food', mealGap: 'Food gap', separateFrom: 'Keep apart from', warnings: 'Warning', purpose: 'Purpose',
  durationDays: 'Duration', nicknames: 'Nicknames', tablet: 'Tablet look', strip: 'Strip look',
}

type Stage = 'idle' | 'recording' | 'transcribing' | 'review' | 'merging' | 'diff'

/** Record → transcript (editable) → fields it fills/changes, highlighted → apply. */
export function VoiceNote({ card, onApply }: { card: Medicine; onApply: (next: Medicine) => void }) {
  const [stage, setStage] = useState<Stage>('idle')
  const [audioKey, setAudioKey] = useState<string | undefined>()
  const [transcript, setTranscript] = useState('')
  const [provider, setProvider] = useState('')
  const [sample, setSample] = useState(() => sampleNoteFor(card.name))
  const [patch, setPatch] = useState<Partial<Medicine>>({})
  const [changes, setChanges] = useState<FieldChange[]>([])
  const [accepted, setAccepted] = useState<Set<DiffField>>(new Set())
  const [error, setError] = useState('')
  const audioUrl = useBlobUrl(audioKey)
  const mock = !useRealStt()


  const record = async () => {
    setError('')
    const ok = await startRecording(90, () => void stop()) // sent as up to four engine requests
    if (!ok && !mock) {
      setError('Microphone unavailable — type the note below instead.')
      setStage('review')
      return
    }
    setStage('recording')
  }
  const stop = async () => {
    setStage('transcribing')
    const blob = await stopRecording()
    try {
      const r = await transcribeNote(blob, sample)
      if (blob) setAudioKey(await putBlob(blob, 'note'))
      setTranscript(r.text)
      setProvider(r.provider)
      setStage('review')
    } catch {
      // The card stays unchanged; nothing is filled from words nobody said.
      setError("Couldn't hear the note. Record it again.")
      setStage('idle')
    }
  }
  const findChanges = async () => {
    setStage('merging')
    const p = await mergeNote(card, transcript)
    const c = diffMedicine(card, p)
    setPatch(p)
    setChanges(c)
    setAccepted(new Set(c.map((x) => x.field)))
    setStage('diff')
  }
  const apply = () => {
    const next = applyChanges(card, patch, changes.filter((c) => accepted.has(c.field)), getApp().patient.routine)
    onApply({ ...next, recording: audioKey ?? next.recording, recordingTranscript: transcript, recordingIsSample: !audioKey })
    setStage('idle')
  }

  return (
    <div className="rounded-2xl border-2 border-line bg-paper p-3">
      <p className="font-bold">🎙 Chemist voice note <span className="font-normal text-ink-2">· केमिस्ट की आवाज़</span></p>
      <p className="text-base text-ink-2">Explain the medicine as you would to the patient. The patient can replay it later.</p>

      {mock && (stage === 'idle' || stage === 'recording') && (
        <label className="mt-2 block text-base">
          <span className="font-bold">Mock STT — note it will “hear”</span>
          <select value={sample} onChange={(e) => setSample(e.target.value)} className="mt-1 min-h-14 w-full rounded-xl border-2 border-line bg-card px-2 text-base">
            {SAMPLE_CHEMIST_NOTES.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      )}

      {stage === 'idle' && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button onClick={() => void record()} className="min-h-14 rounded-xl bg-accent font-bold text-paper">● Record</button>
          <button onClick={() => { setTranscript(mock ? sample : ''); setStage('review') }} className="min-h-14 rounded-xl border-2 border-line font-bold">
            ⌨ Type note
          </button>
        </div>
      )}
      {stage === 'recording' && (
        <div className="mt-2">
          <Waveform active />
          <button onClick={() => void stop()} className="min-h-14 w-full rounded-xl bg-danger font-bold text-white">■ Stop recording</button>
        </div>
      )}
      {(stage === 'transcribing' || stage === 'merging') && (
        <p className="mt-2 font-bold text-ink-2" aria-live="polite">{stage === 'transcribing' ? 'Transcribing…' : 'Finding fields to fill…'}</p>
      )}
      {error && <p className="mt-2 text-base text-danger-2">{error}</p>}

      {(stage === 'review' || stage === 'diff') && (
        <div className="mt-2 space-y-2">
          {audioUrl && <audio controls src={audioUrl} className="w-full" />}
          <label className="block">
            <span className="text-base font-bold">Transcript {provider && <span className="font-normal text-ink-2">({provider}, raw — edit if wrong)</span>}</span>
            <textarea
              value={transcript}
              onChange={(e) => { setTranscript(e.target.value); if (stage === 'diff') setStage('review') }}
              rows={3}
              className="mt-1 w-full rounded-xl border-2 border-line bg-card p-2 text-lg"
            />
          </label>
          {stage === 'review' && (
            <button onClick={() => void findChanges()} disabled={!transcript.trim()} className="min-h-14 w-full rounded-xl bg-accent font-bold text-paper disabled:opacity-50">
              Show what this changes →
            </button>
          )}
        </div>
      )}

      {stage === 'diff' && (
        <div className="mt-3">
          {changes.length === 0 ? (
            <p className="rounded-xl bg-card p-3">No field changes. The recording and transcript will be saved.</p>
          ) : (
            <ul className="space-y-2" aria-label="Changes from voice note">
              {changes.map((c) => (
                <li key={c.field}>
                  <label className="flex min-h-14 items-start gap-3 rounded-xl border-2 border-saffron bg-saffron-soft p-2">
                    <input
                      type="checkbox"
                      className="mt-1 h-6 w-6 accent-[#0e5e47]"
                      checked={accepted.has(c.field)}
                      onChange={(e) => {
                        const next = new Set(accepted)
                        if (e.target.checked) next.add(c.field)
                        else next.delete(c.field)
                        setAccepted(next)
                      }}
                    />
                    <span>
                      <span className="block text-base font-bold">{FIELD_LABEL[c.field]} {c.before ? 'changes' : 'filled'}</span>
                      {c.before && <s className="text-ink-2">{c.before}</s>} {c.before && '→ '}
                      <mark className="rounded bg-saffron px-1 font-bold text-white">{c.after}</mark>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={apply} className="min-h-14 rounded-xl bg-accent font-bold text-paper">
              {changes.length ? `Apply ${accepted.size} change${accepted.size === 1 ? '' : 's'}` : 'Save note'}
            </button>
            <button onClick={() => setStage('idle')} className="min-h-14 rounded-xl border-2 border-line font-bold">Discard</button>
          </div>
        </div>
      )}
    </div>
  )
}
