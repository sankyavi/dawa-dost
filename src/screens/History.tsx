import { useMemo } from 'react'
import { MedPhoto } from '../components/MedPhoto'
import { StatusChip, VerifiedBadge } from '../components/StatusChip'
import { useTodayDoses } from '../components/DoseList'
import { formatTime, label, verifierText } from '../conversation/replyBuilder'
import { formatShortDate, hhmm } from '../domain/time'
import { useApp } from '../store/store'

export function History() {
  const medicines = useApp((s) => s.medicines)
  const turns = useApp((s) => s.turns)
  const doses = useTodayDoses()
  const byId = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines])
  return (
    <div className="space-y-6 pt-4">
      <section>
        <h2 className="mb-2 text-xl font-extrabold">सभी दवाइयाँ · All medicines</h2>
        <ul className="space-y-3">
          {medicines.map((m) => (
            <li key={m.id} className="flex gap-3 overflow-hidden rounded-2xl border-2 border-line bg-card">
              <MedPhoto med={m} className="w-24 shrink-0" />
              <div className="min-w-0 py-2 pr-3">
                <p className="text-xl font-bold">{label(m)}</p>
                <p className="text-lg text-ink-2">{m.purpose} · {m.appearance.tablet}, {m.appearance.strip}</p>
                <VerifiedBadge
                  verified={m.status === 'verified'}
                  by={m.verifiedBy ? `${verifierText(m, 'en')}, ${formatShortDate(m.verifiedBy.at)}` : undefined}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-extrabold">आज का समय · Today's timeline</h2>
        <ol className="relative ml-3 border-l-4 border-line">
          {doses.map((d) => {
            const m = byId.get(d.medicineId)
            return (
              <li key={d.key} className="mb-3 ml-4">
                <span className="absolute -left-[11px] mt-2 h-4 w-4 rounded-full border-4 border-paper bg-accent" aria-hidden />
                <p className="text-lg font-bold tabular-nums">{formatTime(d.time, 'hi')} · {m ? label(m) : d.medicineId}</p>
                <StatusChip status={d.status} />
              </li>
            )
          })}
        </ol>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-extrabold">बातचीत · Conversation history</h2>
        {turns.length === 0 && <p className="text-ink-2">अभी कोई बातचीत नहीं। · No conversation yet.</p>}
        <ul className="space-y-2">
          {[...turns].reverse().map((t, i) => (
            <li key={`${t.at}-${i}`} className={`rounded-2xl p-3 ${t.speaker === 'patient' ? 'ml-6 bg-card' : 'mr-6 bg-accent-soft'}`}>
              <p className="text-base font-bold text-ink-2">
                {t.speaker === 'patient' ? 'मरीज़ · Patient' : 'DawaDost'} · {hhmm(t.at)} · {t.lang}
                {t.via && t.via !== 'voice' ? ` · ${t.via}` : ''}
              </p>
              <p lang={t.lang}>{t.text}</p>
              {t.rawTranscript && <p className="text-base text-ink-2">raw transcript: “{t.rawTranscript}”</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
