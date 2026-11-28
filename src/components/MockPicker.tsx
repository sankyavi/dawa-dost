import { FOLLOW_UPS, SCRIPTED_UTTERANCES } from '../conversation/utterances'
import { setDemo, useApp } from '../store/store'

/** Mock STT: choose what the mic "hears". Shown only while mock STT is on. */
export function MockPicker() {
  const demo = useApp((s) => s.demo)
  const config = useApp((s) => s.config)
  if (!demo.mockStt && config.stt === 'wispr') return null
  return (
    <div className="w-full rounded-2xl border-2 border-dashed border-saffron bg-saffron-soft/60 p-2">
      <label htmlFor="mock-utt" className="block text-base font-bold">
        Mock mic — next phrase it “hears”
      </label>
      <select
        id="mock-utt"
        value={demo.mockUtterance}
        onChange={(e) => setDemo({ mockUtterance: e.target.value })}
        className="mt-1 min-h-14 w-full rounded-xl border-2 border-line bg-card px-2 text-lg"
      >
        <option value="">— choose a phrase —</option>
        <optgroup label="Demo script">
          {SCRIPTED_UTTERANCES.map((u) => (
            <option key={u.id} value={u.text}>{u.id}. {u.text}</option>
          ))}
        </optgroup>
        <optgroup label="Follow-ups">
          {FOLLOW_UPS.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </optgroup>
      </select>
    </div>
  )
}
