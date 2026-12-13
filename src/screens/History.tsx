import { useMemo } from 'react'
import { MedPhoto } from '../components/MedPhoto'
import { StatusChip, VerifiedBadge } from '../components/StatusChip'
import { isLate } from '../domain/schedule'
import { useTodayDoses } from '../components/DoseList'
import { formatTime, label, verifierText } from '../conversation/replyBuilder'
import { formatShortDate, hhmm } from '../domain/time'
import { t, useUiLang } from '../i18n/strings'
import { useApp } from '../store/store'

export function History() {
  const medicines = useApp((s) => s.medicines)
  const turns = useApp((s) => s.turns)
  const doses = useTodayDoses()
  const ui = useUiLang()
  const tr = (k: Parameters<typeof t>[0]) => t(k, ui) // `t` is shadowed by the turn below
  const byId = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines])
  return (
    <div className="space-y-6 pt-4">
      <section>
        <h2 className="mb-2 text-xl font-extrabold">{t('allMedsTitle', ui)}</h2>
        <ul className="space-y-3">
          {medicines.map((m) => (
            <li key={m.id} className="flex gap-3 overflow-hidden rounded-2xl border-2 border-line bg-card">
              <MedPhoto med={m} className="w-24 shrink-0" />
              <div className="min-w-0 py-2 pr-3">
                <p className="line-clamp-2 text-xl font-bold">{label(m)}</p>
                <p className="text-lg text-ink-2">{m.purpose}</p>
                <p className="text-base text-ink-2">{m.appearance.tablet}, {m.appearance.strip}</p>
                {m.status === 'verified' && !!m.warnings?.length && (
                  <p className="mt-1 text-base font-bold">
                    ⚠ {m.warnings.map((w) => tr(`warn_${w}`)).join(' · ')} <span className="font-medium text-ink-2">· {t('notedBy', ui, { who: verifierText(m, ui) })}</span>
                  </p>
                )}
                <VerifiedBadge
                  lang={ui}
                  verified={m.status === 'verified'}
                  by={m.verifiedBy ? `${verifierText(m, ui)}, ${formatShortDate(m.verifiedBy.at)}` : undefined}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-extrabold">{t('timeline', ui)}</h2>
        <ol className="relative ml-3 border-l-4 border-line">
          {doses.map((d) => {
            const m = byId.get(d.medicineId)
            return (
              <li key={d.key} className="mb-3 ml-4">
                <span className="absolute -left-[11px] mt-2 h-4 w-4 rounded-full border-4 border-paper bg-accent" aria-hidden />
                <p className="text-lg font-bold"><span className="tabular-nums">{formatTime(d.time, ui)}</span> <span className="font-medium">{m ? label(m) : d.medicineId}</span></p>
                <StatusChip status={d.status} />
                {isLate(d) && <p className="mt-1 text-base font-bold text-ink-2">{t('takenLate', ui, { time: formatTime(hhmm(d.confirmedAt!), ui) })}</p>}
              </li>
            )
          })}
        </ol>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-extrabold">{t('conversation', ui)}</h2>
        {turns.length === 0 && <p className="text-ink-2">{t('noConversation', ui)}</p>}
        <ul className="space-y-2">
          {[...turns].reverse().map((t, i) => (
            <li key={`${t.at}-${i}`} className={`rounded-2xl p-3 ${t.speaker === 'patient' ? 'ml-6 bg-card' : 'mr-6 bg-accent-soft'}`}>
              <p className="text-base font-bold text-ink-2">
                {t.speaker === 'patient' ? tr('you') : 'DawaDost'}, {hhmm(t.at)}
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
