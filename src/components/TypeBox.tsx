import { useEffect, useRef, useState } from 'react'
import { handleTranscript } from '../store/conversation'
import { useApp } from '../store/store'

export function TypeBox({ autoOpen = false }: { autoOpen?: boolean }) {
  const [opened, setOpen] = useState(false)
  const open = opened || autoOpen // derived, no syncing effect
  const [text, setText] = useState('')
  const busy = useApp((s) => s.busy)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (open) ref.current?.focus()
  }, [open])
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="min-h-14 w-full rounded-2xl font-bold text-accent-2 underline decoration-2 underline-offset-4">
        <span aria-hidden>⌨ </span>लिखकर पूछें · Type instead
      </button>
    )
  return (
    <form
      className="flex w-full gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim() || busy) return
        void handleTranscript(text, 'text')
        setText('')
      }}
    >
      <label htmlFor="ask" className="sr-only">Type your question</label>
      <input
        id="ask"
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="जैसे: sugar wali goli kab leni hai?"
        className="min-h-14 min-w-0 flex-1 rounded-2xl border-2 border-line bg-card px-4 text-lg"
        autoComplete="off"
        enterKeyHint="send"
      />
      <button type="submit" disabled={busy || !text.trim()} className="min-h-14 rounded-2xl bg-accent px-5 font-bold text-paper disabled:opacity-50">
        भेजें · Send
      </button>
    </form>
  )
}
