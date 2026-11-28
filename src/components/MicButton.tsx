import { useRef, useState } from 'react'
import { startRecording, stopRecording } from '../audio/recorder'
import { tts, useRealStt } from '../providers'
import { handleAudio } from '../store/conversation'
import { useApp } from '../store/store'
import { Waveform } from './Waveform'

type Mode = 'idle' | 'listening'

/**
 * Hold to talk. A quick tap (< 400 ms) switches to tap-to-start / tap-to-stop for people who can't hold.
 */
export function MicButton({ compact = false }: { compact?: boolean }) {
  const busy = useApp((s) => s.busy)
  const [mode, setMode] = useState<Mode>('idle')
  const [toggled, setToggled] = useState(false)
  const [micError, setMicError] = useState(false)
  const pressedAt = useRef(0)
  const modeRef = useRef<Mode>('idle')
  const toggledRef = useRef(false)
  const starting = useRef<Promise<void> | null>(null)

  const setM = (m: Mode) => {
    modeRef.current = m
    setMode(m)
  }
  const setT = (t: boolean) => {
    toggledRef.current = t
    setToggled(t)
  }

  const start = () => {
    tts.stop()
    setM('listening')
    starting.current = startRecording().then((ok) => {
      setMicError(!ok)
      if (!ok && useRealStt()) {
        setM('idle')
        setT(false)
      }
    })
  }
  const stop = async () => {
    if (modeRef.current !== 'listening') return
    setM('idle')
    setT(false)
    await starting.current
    const blob = await stopRecording()
    await handleAudio(blob)
  }

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || busy) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    if (modeRef.current === 'listening' && toggledRef.current) {
      void stop()
      return
    }
    pressedAt.current = Date.now()
    start()
  }
  const onUp = () => {
    if (modeRef.current !== 'listening' || toggledRef.current) return
    if (Date.now() - pressedAt.current < 400) setT(true) // tap → stay listening until next tap
    else void stop()
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (modeRef.current === 'listening') void stop()
    else {
      start()
      setT(true)
    }
  }

  const listening = mode === 'listening'
  const size = compact ? 'h-24 w-24' : 'h-28 w-28'
  const status = busy
    ? { hi: 'सोच रहे हैं…', en: 'Thinking…' }
    : listening
      ? toggled
        ? { hi: 'सुन रहे हैं — रोकने के लिए टैप करें', en: 'Listening — tap to stop' }
        : { hi: 'सुन रहे हैं — छोड़ें तो भेजें', en: 'Listening — release to send' }
      : { hi: 'दबाकर बोलिए', en: 'Hold to talk (or tap)' }

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="h-14 w-full">{listening ? <Waveform active /> : null}</div>
      <div className="relative">
        {listening && <span aria-hidden className="listening-ring absolute inset-0 rounded-full bg-accent" />}
        <button
          type="button"
          aria-label={listening ? 'Stop listening' : 'Hold to talk'}
          aria-pressed={listening}
          disabled={busy}
          onPointerDown={onDown}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey}
          onContextMenu={(e) => e.preventDefault()}
          className={`no-callout relative grid ${size} place-items-center rounded-full shadow-[0_6px_0_0_#0a4635] transition active:translate-y-1 active:shadow-[0_2px_0_0_#0a4635] disabled:opacity-60 ${listening ? 'bg-saffron shadow-[0_6px_0_0_#8a4d10]' : 'bg-accent'}`}
        >
          {busy ? (
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-paper border-t-transparent" aria-hidden />
          ) : (
            <svg viewBox="0 0 24 24" className="h-12 w-12 text-paper" fill="currentColor" aria-hidden>
              <rect x="8.5" y="2.5" width="7" height="12.5" rx="3.5" />
              <path d="M5 11.5a7 7 0 0 0 14 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M12 18.5v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>
      <p className="mt-1 text-center text-lg font-bold leading-tight" aria-live="polite">
        {status.hi}
        <span className="block text-base font-medium text-ink-2">{status.en}</span>
      </p>
      {micError && (
        <p className="text-center text-base text-danger-2">
          माइक नहीं मिला। लिखकर पूछिए। · Mic unavailable — type instead.
        </p>
      )}
    </div>
  )
}
