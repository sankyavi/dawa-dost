import { Shield } from '../components/Icons'
import { MedPhoto } from '../components/MedPhoto'
import { MicButton } from '../components/MicButton'
import { doseText, foodText, formatTime, label, purposeWali, verifierText } from '../conversation/replyBuilder'
import { todayDoses } from '../domain/schedule'
import { bi, t, useT, useUiLang } from '../i18n/strings'
import { buzz } from '../lib/haptics'
import { useNow } from '../lib/useNow'
import { reminderFinished, reminderSnooze, reminderTaken, replayReminder } from '../store/scheduler'
import { useApp } from '../store/store'
import { HeardLine } from '../components/ReplyBubble'

/**
 * Full-screen reminder. The time is the headline, the strips are the picture, and "Taken" is the
 * one filled button, pinned to the bottom so it never needs a scroll. Speaking works too.
 */
export function ReminderCard() {
  const reminder = useApp((s) => s.reminder)
  const emergency = useApp((s) => s.emergency)
  const medicines = useApp((s) => s.medicines)
  const log = useApp((s) => s.doseLog)
  const now = useNow(2000)
  const tr = useT()
  const ui = useUiLang()
  if (!reminder || emergency) return null
  const doses = todayDoses(medicines, now, log).filter((d) => reminder.doseKeys.includes(d.key))
  const meds = [...new Set(doses.map((d) => d.medicineId))].map((id) => medicines.find((m) => m.id === id)).filter((m) => m !== undefined)
  if (!meds.length) return null
  const two = meds.length > 1
  const sub = (key: Parameters<typeof tr>[0]) => (ui === 'en' ? null : <span className="block text-sm font-normal text-ink-2">{t(key, 'en')}</span>)
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="rem-title" className="fixed inset-0 z-40 flex justify-center bg-accent-soft">
      <div className="flex w-full max-w-[480px] flex-col">
        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-6 pt-[max(env(safe-area-inset-top),1.25rem)] pb-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 rounded-full bg-card px-3.5 py-2 text-[17px] font-semibold tabular-nums">
              <Clock />
              {formatTime(doses[0]!.time, ui)}{ui === 'en' ? '' : ` · ${formatTime(doses[0]!.time, 'en')}`}
            </span>
            <button onClick={replayReminder} aria-label={tr('repeat')} className="grid h-12 w-12 place-items-center rounded-full bg-card text-accent">
              <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10v4h4l5 4V6L8 10zM16.5 8.5a5 5 0 010 7" /></svg>
            </button>
          </div>

          <div>
            <h1 id="rem-title" className="text-title font-bold">{tr('remTitle')}</h1>
            {ui !== 'en' && <p className="text-lg text-ink-2">{t('remTitle', 'en')}</p>}
          </div>

          {meds.map((m) => {
            const c = doses.find((d) => d.medicineId === m.id)?.courseDay
            const who = verifierText(m, ui)
            return (
              <section key={m.id} className="flex flex-col gap-3.5 rounded-[28px] bg-card p-4">
                <MedPhoto med={m} className={`w-full overflow-hidden rounded-[20px] ${two ? 'aspect-[16/7]' : 'aspect-[16/9]'}`} />
                <div>
                  <p className="line-clamp-2 text-[26px] leading-tight font-bold">{label(m)}</p>
                  <p className="text-lg text-ink-2">{purposeWali(m, ui)}{m.appearance.strip ? ` · ${m.appearance.strip}` : ''}</p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Fact big={doseText(m.dose, ui)} small={ui === 'en' ? '' : m.dose} />
                  <Fact big={foodText(m, ui)} small={ui === 'en' ? '' : foodText(m, 'en')} />
                </div>
                {c && <p className="self-start rounded-full bg-accent-soft px-3 py-0.5 text-lg font-bold text-accent tabular-nums">{tr('courseDay', { day: c.day, of: c.of })}</p>}
                {who && (
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-ok">
                    <Shield />
                    {t('setBy', ui, { who })}{ui === 'en' ? '' : ` · ${t('setBy', 'en', { who: verifierText(m, 'en') })}`}
                  </p>
                )}
              </section>
            )
          })}

          <HeardLine />
          <MicButton quiet pill={<>{t('remSayShort', ui)}{ui !== 'en' && <span className="font-normal text-ink-2"> · Say “le li”</span>}</>} />
        </div>
        <div className="px-6 pt-2 pb-[max(env(safe-area-inset-bottom),1.5rem)]">
          <button
            onClick={() => { buzz(); reminderTaken() }}
            className="flex min-h-16 w-full items-center justify-center gap-2.5 rounded-[20px] bg-accent text-[22px] font-bold text-paper active:scale-[0.98]"
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            {two ? bi('tookBoth', ui) : ui === 'en' ? t('taken', 'en') : `${t('taken', 'hi')} · I took it`}
          </button>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <button onClick={reminderSnooze} className="min-h-14 rounded-[18px] border-[1.5px] border-line-2 bg-card text-[17px] leading-tight font-semibold">
              {ui === 'en' ? 'Later (15 min)' : t('remLater2', ui)}{sub('remLater2')}
            </button>
            <button onClick={() => void reminderFinished()} className="min-h-14 rounded-[18px] border-[1.5px] border-line-2 bg-card text-[17px] leading-tight font-semibold">
              {t('remEmpty2', ui)}{sub('remEmpty2')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Fact({ big, small }: { big: string; small: string }) {
  return (
    <div className="rounded-2xl bg-paper-2 px-3.5 py-2.5">
      <p className="text-[22px] leading-tight font-bold">{big}</p>
      {small && <p className="text-[15px] text-ink-2">{small}</p>}
    </div>
  )
}

const Clock = () => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
)
