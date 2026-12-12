import { useRef, useState } from 'react'
import { startRecording, stopRecording } from '../audio/recorder'
import { tts, useRealStt } from '../providers'
import { handleAudio } from '../store/conversation'
import { useT } from '../i18n/strings'
import { buzz } from '../lib/haptics'
import { useApp } from '../store/store'
import { Waveform } from './Waveform'

type Mode = 'idle' | 'listening'

/**
 * Hold to talk. A quick tap (< 400 ms) switches to tap-to-start / tap-to-stop for people who can't hold.
 * One identical frame everywhere (home, reminder, emergency): a large mic with its status text
 * beside it, so the bar stays short. Status lines are kept short so the frame never changes size.
 */
/** `quiet`: another button is this screen's one action, so the mic is outlined instead of filled. */
export function MicButton({ quiet = false }: { quiet?: boolean }) {
  const busy = useApp((s) => s.busy)
  const transcribing = useApp((s) => s.transcribing)
  const sttError = useApp((s) => s.sttError)
  const tr = useT()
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
    buzz()
    setM('listening')
    // 28 s keeps a question inside one speech-engine request.
    starting.current = startRecording(28, () => void stop()).then((ok) => {
      setMicError(!ok)
      if (!ok && useRealStt()) {
        setM('idle')
        setT(false)
      }
    })
  }
  const stop = async () => {
    if (modeRef.current !== 'listening') return
    buzz()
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
  // Three states under the mic (step 5): speaking, understanding, and what went wrong last time.
  const [title, sub] = busy
    ? [transcribing ? tr('micTranscribing') : tr('micThinking'), '']
    : listening
      ? [tr('micListening'), toggled ? tr('micTapStop') : tr('micRelease')]
      : [tr('micIdle'), tr('micIdleSub')]
  const errorLine = micError
    ? tr('micUnavailable')
    : !busy && !listening && sttError && sttError !== 'too_short'
      ? tr(sttError === 'network' ? 'sttErr_network' : sttError === 'too_long' ? 'sttErr_too_long' : 'sttErr_server')
      : ''

  return (
    <div className="flex items-center gap-4 text-ink">
      <div className="relative shrink-0">
        {listening && <span aria-hidden className="listening-ring absolute inset-0 rounded-full bg-accent" />}
        <button
          type="button"
          aria-label={listening ? tr('micAriaStop') : tr('micAriaStart')}
          aria-pressed={listening}
          disabled={busy}
          onPointerDown={onDown}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey}
          onContextMenu={(e) => e.preventDefault()}
          className={`no-callout relative grid h-24 w-24 place-items-center rounded-full transition disabled:opacity-60 ${listening ? 'bg-saffron text-paper shadow-[0_5px_0_0_#7c3a06]' : quiet ? 'border-[3px] border-accent bg-card text-accent' : 'bg-accent text-paper shadow-[0_5px_0_0_#0a4635] active:translate-y-1 active:shadow-[0_2px_0_0_#0a4635]'}`}
        >
          {busy ? (
            <span className="h-9 w-9 animate-spin rounded-full border-4 border-current border-t-transparent" aria-hidden />
          ) : (
            <svg viewBox="0 0 24 24" className="h-12 w-12" fill="currentColor" aria-hidden>
              <rect x="8.5" y="2.5" width="7" height="12.5" rx="3.5" />
              <path d="M5 11.5a7 7 0 0 0 14 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M12 18.5v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="text-xl leading-tight font-extrabold">{title}</p>
        {/* While listening the waveform takes the sub-line's place, so the frame never changes height. */}
        {listening ? (
          <div className="mt-1 h-7"><Waveform active /></div>
        ) : errorLine ? (
          <p className="mt-1 text-base leading-snug font-bold text-saffron">{errorLine}</p>
        ) : (
          sub && <p className="mt-1 text-lg text-ink-2">{sub}</p>
        )}
      </div>
    </div>
  )
}
