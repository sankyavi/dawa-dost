import type { ExtractedMedicine, Medicine, TimeOfDay } from '../../../shared/types'
import { mockInterpret } from '../../conversation/mockInterpret'
import { COLORS, PURPOSES, STRIP_WORDS, TABLET_WORDS, TIMES_OF_DAY, canonicalOf, hasAny, normalize, words } from '../../conversation/normalize'
import { mockSimpleExplanation } from '../../conversation/replyBuilder'
import type { Llm } from '../interfaces'

/** Matches /public/demo/prescription.jpg. The smudged Pantoprazole food instruction is flagged for review. */
export const MOCK_EXTRACTION: ExtractedMedicine[] = [
  { name: 'Metformin', strength: '500mg', dose: '1 tablet', times: ['morning', 'evening'], food: 'after', purpose: 'sugar', durationDays: 30, needsReview: [] },
  { name: 'Amlodipine', strength: '5mg', dose: '1 tablet', times: ['morning'], food: 'any', purpose: 'blood pressure', durationDays: 30, needsReview: [] },
  { name: 'Atorvastatin', strength: '10mg', dose: '1 tablet', times: ['night'], food: 'after', purpose: 'cholesterol', durationDays: 30, needsReview: [] },
  { name: 'Pantoprazole', strength: '40mg', dose: '1 tablet', times: ['morning'], food: 'any', purpose: 'acidity', durationDays: 15, needsReview: ['food'] },
]

const PURPOSE_LABEL: Record<string, string> = {
  sugar: 'sugar', bp: 'blood pressure', cholesterol: 'cholesterol', acidity: 'acidity', thyroid: 'thyroid', pain: 'pain',
}
const NUM: Record<string, number> = { ek: 1, one: 1, '1': 1, एक: 1, do: 2, two: 2, '2': 2, दो: 2, teen: 3, three: 3, '3': 3, तीन: 3 }

/** Rule-based voice-note merge: only fields the chemist clearly said. */
export function mockMerge(card: Medicine, transcript: string): Partial<Medicine> {
  const t = normalize(transcript)
  const out: Partial<Medicine> = {}

  const times = (Object.entries(TIMES_OF_DAY) as [TimeOfDay, string[]][]).filter(([, syns]) => hasAny(t, syns)).map(([k]) => k)
  // "raat khane ke baad" (after dinner) is the 20:30 evening slot; plain "raat"/bedtime stays night.
  if (times.includes('night') && hasAny(t, ['raat khane', 'raat ko khane', 'raat ke khane', 'dinner', 'रात खाने', 'रात को खाने', 'रात के खाने'])) {
    times.splice(times.indexOf('night'), 1, 'evening')
  }
  if (times.length) out.times = [...new Set(times)]

  if (hasAny(t, ['khali pet', 'खाली पेट', 'empty stomach', 'khane se pehle', 'खाने से पहले', 'nashte se pehle', 'नाश्ते से पहले', 'before food', 'before breakfast'])) out.food = 'before'
  else if (hasAny(t, ['koi farak nahi', 'कोई फर्क नहीं', 'kabhi bhi', 'anytime', 'any time'])) out.food = 'any'
  else if (hasAny(t, ['khane ke baad', 'खाने के बाद', 'nashte ke baad', 'नाश्ते के बाद', 'after food', 'after meals', 'after breakfast', 'after dinner'])) out.food = 'after'
  else if (hasAny(t, ['khane ke saath', 'खाने के साथ', 'with food'])) out.food = 'with'

  const ws = words(t)
  ws.forEach((w, i) => {
    const n = NUM[w]
    if (n && hasAny(ws.slice(i + 1, i + 2).join(' '), [...TABLET_WORDS, 'capsule', 'कैप्सूल'])) out.dose = n === 1 ? '1 tablet' : `${n} tablets`
  })
  if (hasAny(t, ['aadhi goli', 'आधी गोली', 'half tablet'])) out.dose = 'half tablet'

  const purpose = canonicalOf(PURPOSES, t)[0]
  if (purpose) out.purpose = PURPOSE_LABEL[purpose] ?? purpose

  const nick = /(\p{L}+)\s+(wali|waali|वाली)/u.exec(t)
  if (nick && !['ki', 'की', 'yeh', 'यह'].includes(nick[1]!)) {
    const nn = `${nick[1]} wali`
    if (!card.nicknames.some((x) => normalize(x).includes(normalize(nn)))) out.nicknames = [...card.nicknames, nn]
  }

  const look: { tablet?: string; strip?: string } = {}
  ws.forEach((w, i) => {
    const color = canonicalOf(COLORS, w)[0]
    if (!color) return
    const next = ws.slice(i + 1, i + 3).join(' ')
    // Keep the existing richer description ("yellow oval") when the colour already matches.
    if (hasAny(next, STRIP_WORDS)) {
      if (!canonicalOf(COLORS, card.appearance.strip).includes(color)) look.strip = `${color} strip`
    } else if (hasAny(next, TABLET_WORDS)) {
      if (!canonicalOf(COLORS, card.appearance.tablet).includes(color)) look.tablet = color
    }
  })
  if (look.tablet || look.strip) out.appearance = { tablet: look.tablet ?? card.appearance.tablet, strip: look.strip ?? card.appearance.strip }

  const dur = /(\d+)\s*(din|days|day|दिन)/u.exec(t)
  if (dur) out.durationDays = Number(dur[1])
  return out
}

/** Sample chemist voice notes for mock STT on the chemist screen. */
export const SAMPLE_CHEMIST_NOTES: string[] = [
  'Yeh gas wali goli hai. Subah khali pet, nashte se pehle ek goli. Peeli goli, neeli strip.',
  'Yeh sugar wali goli hai. Ek goli subah nashte ke baad aur ek raat khane ke baad. Safed goli, laal strip.',
  'Yeh BP wali goli hai. Roz subah ek goli. Chhoti safed goli, laal strip.',
  'Yeh cholesterol wali hai. Raat ko sone se pehle ek goli. Gulabi goli, silver strip.',
]

export const mockLlm: Llm = {
  async extractPrescription() {
    await new Promise((r) => setTimeout(r, 900))
    return structuredClone(MOCK_EXTRACTION)
  },
  async mergeVoiceNote(card, transcript) {
    return mockMerge(card, transcript)
  },
  async interpret(input) {
    return mockInterpret(input)
  },
  async simpleExplanation(med, lang) {
    return mockSimpleExplanation(med, lang === 'hi' ? 'hi' : 'en')
  },
}
