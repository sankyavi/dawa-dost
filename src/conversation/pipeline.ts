// record → STT → [emergency check] → [unverified check] → interpret → state machine → reply
import type { ConvState, DoseEvent, Interpretation, InterpretInput, Lang, Meal, Medicine } from '../../shared/types'
import { detectEmergency, mustRefer } from './emergency'
import { chooseReplyLang, detectLanguage, type TemplateLang } from './lang'
import { matchMedicines } from './mockInterpret'
import { normalize } from './normalize'
import { R } from './replyBuilder'
import { step, type StepResult } from './stateMachine'

export interface PipelineInput {
  transcript: string
  sttLanguage?: string
  state: ConvState
  medicines: Medicine[] // ALL medicines; filtered to verified here
  doses: DoseEvent[]
  profileLang: Lang
  nowIso: string
  interpret: (input: InterpretInput) => Promise<Interpretation>
  /** Today's meals and the demo clock (enable meal-aware replies). */
  meals?: Partial<Record<Meal, number>>
  now?: number
}

export interface PipelineResult extends StepResult {
  interpretation?: Interpretation
  emergency: boolean
  lang: TemplateLang
}

const UNCLEAR: Omit<Interpretation, 'language' | 'languageConfidence'> = { intent: 'unclear', candidateMedicineIds: [], matchedOn: [] }

export async function runPipeline(input: PipelineInput): Promise<PipelineResult> {
  const verified = input.medicines.filter((m) => m.status === 'verified')
  const unverified = input.medicines.filter((m) => m.status !== 'verified')
  const ours = detectLanguage(input.transcript)
  const stt = input.sttLanguage
    ? { lang: (['hi', 'en', 'kn', 'ta', 'te'].includes(input.sttLanguage) ? input.sttLanguage : 'unknown') as Lang | 'unknown', confidence: 0.75 }
    : undefined
  const sticky = input.state.lang && input.state.phase !== 'idle' ? [{ lang: input.state.lang, confidence: 0.7 }] : []
  const pickLang = (llm?: Interpretation) =>
    chooseReplyLang(
      [
        ...(llm ? [{ lang: llm.language, confidence: llm.languageConfidence }] : []),
        ours,
        ...(stt ? [stt] : []),
        ...sticky,
      ],
      input.profileLang,
    )
  const ctx = (lang: TemplateLang) => ({ medicines: verified, doses: input.doses, lang, meals: input.meals, now: input.now })

  // 1. Deterministic emergency net, before anything else.
  if (detectEmergency(input.transcript).matched) {
    const lang = pickLang()
    return { ...step(input.state, { ...UNCLEAR, intent: 'emergency', language: ours.lang, languageConfidence: ours.confidence }, ctx(lang)), emergency: true, lang }
  }

  // 1b. Questions that always refer (her own reading, "does this make me dizzy?"), before any LLM.
  if (mustRefer(input.transcript, input.medicines.map((m) => m.strength))) {
    const lang = pickLang()
    return { ...step(input.state, { ...UNCLEAR, intent: 'out_of_scope', language: ours.lang, languageConfidence: ours.confidence }, ctx(lang)), emergency: false, lang }
  }

  // 2. Unverified medicine mentioned by name/nickname (and no verified identity match) → refuse.
  const text = normalize(input.transcript)
  if (text && unverified.length) {
    const hitVerified = matchMedicines(text, verified).matchedOn.some((o) => o !== 'appearance')
    const hitUnverified = matchMedicines(text, unverified)
    const named = hitUnverified.matchedOn.some((o) => o === 'name' || o === 'nickname')
    if (!hitVerified && named) {
      const lang = pickLang()
      const m = unverified.find((u) => u.id === hitUnverified.ids[0])!
      return {
        state: { phase: 'idle', candidates: [], failures: 0, lang },
        reply: { kind: 'unverified', text: R.unverified(m, lang), lang, medicineIds: [], buttons: ['call_chemist'] },
        effects: [],
        emergency: false,
        lang,
      }
    }
  }

  // 3. Interpret (LLM or rule-based). Never throws: failures become `unclear`.
  let it: Interpretation
  try {
    it = await input.interpret({
      transcript: input.transcript,
      detectedLanguage: input.sttLanguage,
      medicines: verified,
      nowIso: input.nowIso,
      state: input.state,
    })
  } catch {
    it = { ...UNCLEAR, language: ours.lang, languageConfidence: ours.confidence }
  }
  // Defence in depth: drop any id that isn't a verified medicine.
  it = { ...it, candidateMedicineIds: it.candidateMedicineIds.filter((id) => verified.some((m) => m.id === id)) }

  const lang = pickLang(it)
  const result = step(input.state, it, ctx(lang))
  return { ...result, interpretation: it, emergency: it.intent === 'emergency', lang }
}
