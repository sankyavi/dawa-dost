import { useRef, useState, type ReactNode } from 'react'
import { startRecording, stopRecording } from '../audio/recorder'
import { tts, useRealStt } from '../providers'
import { handleAudio } from '../store/conversation'
import { bi, useT, useUiLang } from '../i18n/strings'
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
/** `dock`: the Home bottom bar (design screen 1): the button raised in the middle, its state under it. */
/** `pill`: the reminder's white "say it" pill with a small mic; the text is what to say. */
export function MicButton({ quiet = false, dock = false, pill }: { quiet?: boolean; dock?: boolean; pill?: ReactNode }) {
  const busy = useApp((s) => s.busy)
  const transcribing = useApp((s) => s.transcribing)
  const sttError = useApp((s) => s.sttError)
  const tr = useT()
  const ui = useUiLang()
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

  const button = (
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
      className={`no-callout relative grid shrink-0 place-items-center rounded-full transition disabled:opacity-60 ${pill ? 'h-11 w-11' : dock ? 'h-[84px] w-[84px] shadow-[0_0_0_8px_var(--color-accent-soft),0_10px_24px_rgba(61,59,184,0.3)]' : 'h-24 w-24'} ${listening ? 'bg-accent-2 text-paper' : quiet ? 'border-[3px] border-accent bg-card text-accent' : 'bg-accent text-paper active:scale-95'}`}
    >
      {busy ? (
        <span className="h-6 w-6 animate-spin rounded-full border-4 border-current border-t-transparent" aria-hidden />
      ) : (
        <svg viewBox="0 0 24 24" className={pill ? 'h-[22px] w-[22px]' : dock ? 'h-9 w-9' : 'h-12 w-12'} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
          <rect x="9" y="3" width="6" height="11" rx="3" fill={listening ? 'currentColor' : 'none'} />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
        </svg>
      )}
    </button>
  )
  const ring = listening && <span aria-hidden className="listening-ring absolute inset-0 rounded-full bg-accent" />
  // While listening the waveform takes the sub-line's place, so the frame never changes height.
  const subLine = listening ? (
    <div className="mt-1 h-7"><Waveform active /></div>
  ) : errorLine ? (
    <p className="mt-1 text-base leading-snug font-bold text-saffron">{errorLine}</p>
  ) : (
    sub && <p className="mt-1 text-lg text-ink-2">{sub}</p>
  )

  if (pill)
    return (
      <div className="flex items-center gap-3 rounded-full bg-card py-2.5 pr-4 pl-2.5 text-ink">
        <div className="relative shrink-0">
          {ring}
          {button}
        </div>
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="text-lg leading-snug font-semibold">{busy || listening ? title : pill}</p>
          {(listening || errorLine) && <div className="[&>div]:mt-0 [&>div]:h-6 [&>p]:mt-0 [&>p]:text-sm">{subLine}</div>}
        </div>
      </div>
    )

  if (dock)
    return (
      <div className="flex min-w-0 flex-col items-center text-center text-ink">
        <div className="relative -mt-[34px] shrink-0">
          {ring}
          {button}
        </div>
        <div className="mt-1.5 w-full" aria-live="polite">
          <p className="text-[15px] leading-tight font-bold whitespace-nowrap">{busy || listening ? title : bi('micAsk', ui)}</p>
          {(busy || listening || errorLine) && <div className="[&>p]:text-sm [&>p]:leading-snug">{subLine}</div>}
        </div>
      </div>
    )

  return (
    <div className="flex items-center gap-4 text-ink">
      <div className="relative shrink-0">
        {ring}
        {button}
      </div>
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="text-xl leading-tight font-extrabold">{title}</p>
        {subLine}
      </div>
    </div>
  )
}
