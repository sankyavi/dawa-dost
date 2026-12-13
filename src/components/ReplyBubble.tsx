import { useMemo } from 'react'
import type { Medicine } from '../../shared/types'
import { doseText, foodText, formatTime, label, purposeShort, purposeWali, verifierText } from '../conversation/replyBuilder'
import { answerYesNo, explain, playRecording, repeatLast, tapMedicine } from '../store/conversation'
import { bi, ordinal, t, useT, useUiLang } from '../i18n/strings'
import { Shield } from './Icons'
import { useApp } from '../store/store'
import { MedPhoto } from './MedPhoto'
import { usePrimary } from './DoseList'

export function HeardLine() {
  const t = useApp((s) => s.lastTranscript)
  // The engine name is for the demo team, not the patient: shown only while Demo controls are open.
  const demoOpen = useApp((s) => s.demoOpen)
  const tr = useT()
  const ui = useUiLang()
  if (!t) return null
  return (
    <div className="rise ml-10 rounded-[22px_22px_6px_22px] bg-lilac px-4 py-3 text-lg">
      <span className="block text-sm font-semibold text-ink-2">
        {bi(t.via === 'voice' ? 'heard' : t.via === 'text' ? 'typed' : 'tapped', ui)}
        {demoOpen && t.via === 'voice' && t.provider && <span className="font-normal"> ({t.provider === 'mock' ? 'mock STT' : t.provider}, raw)</span>}
      </span>
      {t.text ? <span className="leading-snug">“{t.text}”</span> : <span className="italic text-ink-2">{tr('nothingHeard')}</span>}
    </div>
  )
}

export function ReplyBubble() {
  const reply = useApp((s) => s.lastReply)
  const medicines = useApp((s) => s.medicines)
  const explanation = useApp((s) => s.explanation)
  const busy = useApp((s) => s.busy)
  const chemist = useApp((s) => s.patient.chemist)
  const focusMedicineId = useApp((s) => s.conv.focusMedicineId)
  const tr = useT()
  const ui = useUiLang()
  const primary = usePrimary()
  const index = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines])
  if (!reply || reply.kind === 'emergency') return null
  const byId = (id: string) => index.get(id)
  const photos = reply.medicineIds.map(byId).filter((m): m is Medicine => !!m)
  const focus = focusMedicineId ? byId(focusMedicineId) : photos[0]
  const isChoice = !!reply.choices?.length
  const tone = reply.kind === 'refer' || reply.kind === 'unverified' ? 'bg-saffron-soft' : 'bg-card'
  const facts = reply.doseFacts && focus && !isChoice ? focus : undefined
  const soft = 'flex min-h-[52px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-accent-soft px-3 text-[17px] font-semibold text-accent'

  return (
    <section aria-live="polite" className={`rise flex flex-col gap-4 rounded-[28px] p-5 ${tone}`}>
      {!isChoice && photos.length > 0 && (
        <div className="flex flex-col gap-3">
          {photos.map((m) => (
            <div key={m.id} className="flex items-center gap-3.5">
              <MedPhoto med={m} className="h-16 w-[88px] shrink-0 overflow-hidden rounded-[18px]" />
              <div className="min-w-0">
                <p className="line-clamp-2 text-[22px] leading-tight font-bold">{label(m)}</p>
                <p className="text-base text-ink-2">{purposeWali(m, ui)}{m.appearance.strip ? ` · ${m.appearance.strip}` : ''}</p>
                {/* G11: the alcohol answer shows whose note it is, so it's clearly not the app's advice. */}
                {reply.kind === 'refer' && m.warnings?.includes('no_alcohol') && m.verifiedBy && (
                  <p className="text-base font-medium text-ink-2">{tr('notedBy', { who: verifierText(m, ui) })}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-2xl leading-snug font-bold" lang={reply.lang}>{reply.text}</p>

      {facts && (
        <div className="grid grid-cols-3 gap-2">
          <Tile label={bi('howMuch', ui)} value={doseText(facts.dose, reply.lang)} />
          <Tile label={bi('whenTile', ui)} value={facts.schedule.map((x) => formatTime(x, reply.lang)).join(', ')} />
          <Tile label={bi('howTile', ui)} value={foodText(facts, reply.lang)} />
        </div>
      )}
      {facts?.verifiedBy && (
        <p className="-mt-1 flex items-center gap-2 text-[15px] font-semibold text-ok">
          <Shield />
          {t('checkedBy', ui, { who: verifierText(facts, ui) })}{ui === 'en' ? '' : ` · ${t('checkedBy', 'en', { who: verifierText(facts, 'en') })}`}
        </p>
      )}

      {isChoice && (
        <div data-tap className={`grid gap-3 ${reply.choices!.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {reply.choices!.map((id, i) => {
            const m = byId(id)
            if (!m) return null
            return (
              <button
                key={id}
                onClick={() => void tapMedicine(id)}
                disabled={busy}
                className="overflow-hidden rounded-[20px] border-[1.5px] border-line-2 bg-card text-left active:border-accent"
              >
                <MedPhoto med={m} className="aspect-[16/11] w-full" />
                <span className="block p-2.5 leading-tight">
                  <span className="block text-base font-semibold text-ink-2">{ordinal(i, ui)}</span>
                  <span className="block font-bold">{label(m)}</span>
                  <span className="block text-base">{purposeShort(m, reply.lang)}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}

      {reply.yesNo && (
        <div data-tap className="grid grid-cols-2 gap-3">
          <button onClick={() => void answerYesNo(true)} disabled={busy} className={`min-h-16 rounded-[20px] text-btn font-bold ${primary === 'answer' ? 'bg-accent text-paper' : 'border-2 border-accent bg-card text-accent'}`}>
            {tr('yes')}
          </button>
          <button onClick={() => void answerYesNo(false)} disabled={busy} className="min-h-16 rounded-[20px] border-2 border-line-2 bg-card text-btn font-bold">
            {tr('no')}
          </button>
        </div>
      )}

      {explanation && (
        <p className="rise rounded-2xl bg-paper-2 p-3 text-lg" lang={reply.lang}>
          <span className="block text-base font-bold text-accent">{tr('inSimpleWords')}</span>
          {explanation.text}
        </p>
      )}

      <div className="flex flex-wrap gap-2.5">
        <button onClick={repeatLast} className={soft}>
          <Speaker />{tr('hearAgain')}
        </button>
        {reply.buttons.includes('play_recording') && focus && (focus.recording || focus.recordingTranscript) && (
          <button onClick={() => void playRecording(focus.id)} className={`${soft} flex-col gap-0 py-1.5`}>
            <span className="flex items-center gap-1.5"><Play />{tr('theirVoice')}</span>
            {focus.recordingIsSample && !focus.recording && <span className="block text-sm font-medium opacity-90">{tr('sampleRecording')}</span>}
          </button>
        )}
        {reply.buttons.includes('simple_explanation') && focus && (
          <button onClick={() => void explain(focus.id, reply.lang)} disabled={busy} className={soft}>
            <span aria-hidden>💬</span>{tr('simpleExplanation')}
          </button>
        )}
        {reply.buttons.includes('call_chemist') && (
          <a href={chemist.phone ? `tel:${chemist.phone}` : undefined} aria-disabled={!chemist.phone} className={`grid min-h-14 w-full place-items-center rounded-[20px] px-3 text-center text-lg font-bold ${primary === 'call' ? 'bg-accent text-paper' : 'border-2 border-accent bg-card text-accent'}`}>
            <span className="flex items-center gap-2"><Phone />{tr('callChemist')}</span>
            {!chemist.phone && <span className="text-sm font-medium">(set DEMO_CHEMIST_PHONE)</span>}
          </a>
        )}
      </div>
    </section>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-accent-soft px-2.5 py-3">
      <p className="text-sm leading-tight text-ink-2">{label}</p>
      <p className="mt-1 text-lg leading-snug font-bold">{value}</p>
    </div>
  )
}

const icon = 'h-5 w-5 shrink-0'
const Speaker = () => (
  <svg aria-hidden viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10v4h4l5 4V6L8 10zM16.5 8.5a5 5 0 010 7" /></svg>
)
const Play = () => (
  <svg aria-hidden viewBox="0 0 24 24" className={icon} fill="currentColor"><path d="M8 5.5v13l10-6.5z" /></svg>
)
const Phone = () => (
  <svg aria-hidden viewBox="0 0 24 24" className={icon} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" /></svg>
)
