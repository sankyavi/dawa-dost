import { useEffect, useRef, useState } from 'react'
import { MicButton } from '../components/MicButton'
import { EMERGENCY_TIMEOUT_MS, alertCaregiver, closeEmergency } from '../store/emergency'
import { useApp } from '../store/store'

export function EmergencyPanel() {
  const e = useApp((s) => s.emergency)
  const caregiver = useApp((s) => s.patient.caregiver)
  const [left, setLeft] = useState(10)
  const callRef = useRef<HTMLAnchorElement>(null)
  const open = !!e
  // Move focus into the panel when it opens (the app behind it is made inert in App.tsx).
  useEffect(() => {
    if (open) callRef.current?.focus()
  }, [open])
  useEffect(() => {
    if (!e?.askedAt || e.answer) return
    const tick = () => setLeft(Math.max(0, Math.ceil((e.askedAt! + EMERGENCY_TIMEOUT_MS - Date.now()) / 1000)))
    tick()
    const t = setInterval(tick, 250)
    return () => clearInterval(t)
  }, [e?.askedAt, e?.answer])
  if (!e) return null
  if (e.kind === 'self_harm') return <SupportPanel />
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="em-title" className="fixed inset-0 z-50 flex justify-center bg-danger text-white">
      <div className="flex w-full max-w-[480px] flex-col gap-4 overflow-y-auto p-5 [&>*]:shrink-0 pt-[max(env(safe-area-inset-top),1.25rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]">
        <h1 id="em-title" className="font-display text-4xl leading-tight font-extrabold">
          क्या आपको इमरजेंसी है?
          <span className="block text-2xl font-bold opacity-95">Is this an emergency?</span>
        </h1>
        {e.transcript && <p className="text-lg opacity-90">आपने कहा · You said: “{e.transcript}”</p>}

        <a ref={callRef} href="tel:108" className="grid min-h-28 place-items-center rounded-2xl bg-white text-center text-danger-2 shadow-[0_6px_0_0_#5c120e] active:translate-y-1">
          <span className="font-display text-5xl font-extrabold">📞 108</span>
          <span className="text-xl font-bold">एम्बुलेंस को कॉल करें · Call ambulance</span>
        </a>
        {caregiver.phone && (
          <a href={`tel:${caregiver.phone}`} className="grid min-h-16 place-items-center rounded-2xl border-2 border-white text-xl font-bold">
            📞 {caregiver.name} को कॉल करें · Call {caregiver.name}
          </a>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => void alertCaregiver('yes')} className="min-h-16 rounded-2xl bg-white text-xl font-extrabold text-danger-2">
            हाँ · Yes
          </button>
          <button onClick={closeEmergency} className="min-h-16 rounded-2xl border-2 border-white text-xl font-extrabold">
            नहीं, ठीक हूँ · No, I'm OK
          </button>
        </div>
        {/* Below the Yes/No buttons, with a fixed min height, so its changing text never moves them. */}
        <div className="min-h-[7.5rem] rounded-2xl bg-danger-2/60 p-4 text-lg" aria-live="assertive">
          {e.alerted ? (
            <p className="font-bold">✓ {caregiver.name} को संदेश भेजा गया · SMS sent to {caregiver.name} ({caregiver.relation})</p>
          ) : e.askedAt ? (
            <p>
              जवाब नहीं मिला तो {left} सेकंड में {caregiver.name} को संदेश जाएगा।
              <span className="block opacity-90">No answer in {left}s → {caregiver.name} gets an SMS.</span>
            </p>
          ) : (
            <p>पूछ रहे हैं… · Asking…</p>
          )}
        </div>

        <MicButton />
      </div>
    </div>
  )
}

/**
 * G18: self-harm words. Calm, not alarm-red: Tele-MANAS (14416, free, 24 hours) first, 108 if in
 * danger, and her family. Closes only when she taps Close.
 */
function SupportPanel() {
  const caregiver = useApp((s) => s.patient.caregiver)
  const alerted = useApp((s) => !!s.emergency?.alerted)
  const ref = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="sp-title" className="fixed inset-0 z-50 flex justify-center bg-paper">
      <div className="flex w-full max-w-[480px] flex-col gap-4 overflow-y-auto p-5 [&>*]:shrink-0 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.25rem)]">
        <h1 id="sp-title" className="font-display text-4xl leading-tight font-extrabold text-accent-2">
          <span lang="hi">आप अकेले नहीं हैं।</span>
          <span className="block text-2xl font-bold text-ink">You're not alone.</span>
        </h1>
        <p className="text-xl">
          <span lang="hi">अभी किसी से बात कीजिए।</span>
          <span className="block text-ink-2">Please talk to someone now.</span>
        </p>

        <a ref={ref} href="tel:14416" className="grid min-h-28 place-items-center rounded-2xl bg-accent px-3 text-center text-paper shadow-[0_6px_0_0_#0a4635] active:translate-y-1">
          <span className="font-display text-4xl font-extrabold">📞 Tele-MANAS 14416</span>
          <span className="text-lg font-bold"><span lang="hi">मुफ़्त, दिन-रात बात करने के लिए</span> · Free, day and night</span>
        </a>
        <a href="tel:108" className="grid min-h-16 place-items-center rounded-2xl border-2 border-danger px-3 py-2 text-center text-danger-2">
          <span className="text-2xl font-extrabold">📞 108</span>
          <span className="text-lg font-bold"><span lang="hi">ख़तरा हो तो</span> · If you're in danger</span>
        </a>
        {caregiver.phone && (
          <a href={`tel:${caregiver.phone}`} className="grid min-h-16 place-items-center rounded-2xl border-2 border-line bg-card text-xl font-bold">
            📞 <span lang="hi">{caregiver.name} को कॉल करें</span> · Call {caregiver.name}
          </a>
        )}
        {alerted && (
          <p className="rounded-2xl bg-accent-soft p-4 text-lg" aria-live="polite">
            ✓ <span lang="hi">{caregiver.name} को संदेश भेजा गया</span> · {caregiver.name} has been sent a message
          </p>
        )}
        <button onClick={closeEmergency} className="mt-auto min-h-14 rounded-2xl border-2 border-line text-lg font-bold">
          <span lang="hi">बंद करें</span> · Close
        </button>
      </div>
    </div>
  )
}
