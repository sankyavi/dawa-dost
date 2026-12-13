import { MedPhoto } from '../components/MedPhoto'
import { MicButton } from '../components/MicButton'
import { formatTime, label } from '../conversation/replyBuilder'
import { todayDoses } from '../domain/schedule'
import { useT, useUiLang } from '../i18n/strings'
import { buzz } from '../lib/haptics'
import { useNow } from '../lib/useNow'
import { reminderFinished, reminderSnooze, reminderTaken } from '../store/scheduler'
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
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="rem-title" className="fixed inset-0 z-40 flex justify-center bg-paper">
      <div className="flex w-full max-w-[480px] flex-col">
        <div className="flex-1 overflow-y-auto px-5 pt-[max(env(safe-area-inset-top),1.25rem)] pb-4">
          <h1 id="rem-title" className="text-2xl font-extrabold text-saffron">{tr('remTitle')}</h1>
          <p className="text-[2.5rem] leading-tight font-extrabold tabular-nums">{formatTime(doses[0]!.time, ui)}</p>
          <div className={`mt-4 grid gap-3 ${two ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {meds.map((m) => (
              <div key={m.id}>
                <MedPhoto med={m} className={`w-full rounded-xl ${two ? 'aspect-[4/3]' : 'aspect-[16/9]'}`} />
                <p className="mt-2 line-clamp-2 text-xl leading-snug font-extrabold">{label(m)}</p>
                {(() => {
                  const c = doses.find((d) => d.medicineId === m.id)?.courseDay
                  return c ? (
                    <p className="mt-1 inline-block rounded-full bg-accent-soft px-3 py-0.5 text-lg font-bold text-accent-2 tabular-nums">
                      {tr('courseDay', { day: c.day, of: c.of })}
                    </p>
                  ) : null
                })()}
                <p className="line-clamp-2 text-lg leading-snug text-ink-2">{m.dose}, “{m.nicknames[0] ?? m.purpose}”</p>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-3">
            <HeardLine />
            <MicButton quiet />
            <p className="text-base text-ink-2">{tr('remSay')}</p>
          </div>
        </div>
        <div className="border-t border-line bg-paper px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1rem)]">
          <button
            onClick={() => { buzz(); reminderTaken() }}
            className="min-h-16 w-full rounded-xl bg-accent text-xl font-extrabold text-paper shadow-[0_4px_0_0_#0a4635] active:translate-y-0.5 active:shadow-[0_2px_0_0_#0a4635]"
          >
            <span aria-hidden>✓ </span>{two ? tr('tookBoth') : tr('taken')}
          </button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={reminderSnooze} className="min-h-14 rounded-xl border-2 border-line text-lg font-bold">{tr('remLater')}</button>
            <button onClick={() => void reminderFinished()} className="min-h-14 rounded-xl border-2 border-line text-lg font-bold">{tr('remFinished')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
