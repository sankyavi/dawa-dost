import type { ExtractedMedicine, Medicine, TimeOfDay } from '../../../shared/types'
import { MOCK_EXTRACTIONS, type SampleRx } from '../../domain/demo'
import { mockInterpret } from '../../conversation/mockInterpret'
import { COLORS, PURPOSES, STRIP_WORDS, TABLET_WORDS, TIMES_OF_DAY, canonicalOf, hasAny, normalize, words } from '../../conversation/normalize'
import { mockSimpleExplanation } from '../../conversation/replyBuilder'
import type { Llm } from '../interfaces'

/** The original four-medicine sample (kept for tests). */
export const MOCK_EXTRACTION: ExtractedMedicine[] = [
  { name: 'Metformin', strength: '500mg', dose: '1 tablet', times: ['morning', 'evening'], food: 'after', purpose: 'sugar', durationDays: 30, needsReview: [] },
  { name: 'Amlodipine', strength: '5mg', dose: '1 tablet', times: ['morning'], food: 'any', purpose: 'blood pressure', durationDays: 30, needsReview: [] },
  { name: 'Atorvastatin', strength: '10mg', dose: '1 tablet', times: ['night'], food: 'after', purpose: 'cholesterol', durationDays: 30, needsReview: [] },
  { name: 'Pantoprazole', strength: '40mg', dose: '1 tablet', times: ['morning'], food: 'any', purpose: 'acidity', durationDays: 15, needsReview: ['food'] },
]

const PURPOSE_LABEL: Record<string, string> = {
  sugar: 'sugar', bp: 'blood pressure', cholesterol: 'cholesterol', acidity: 'acidity', thyroid: 'thyroid', pain: 'pain', calcium: 'calcium', infection: 'infection',
}
const WORD_NUM: Record<string, number> = {
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, five: 5, saat: 7, seven: 7,
  das: 10, ten: 10, pandrah: 15, fifteen: 15, tees: 30, thirty: 30, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'सात': 7, 'दस': 10,
}
const NUM: Record<string, number> = { ek: 1, one: 1, '1': 1, एक: 1, do: 2, two: 2, '2': 2, दो: 2, teen: 3, three: 3, '3': 3, तीन: 3 }

const HOUR_NUM: Record<string, number> = {
  ...WORD_NUM, chhe: 6, chhah: 6, chah: 6, che: 6, six: 6, aath: 8, eight: 8, nau: 9, nine: 9, gyarah: 11, eleven: 11, barah: 12, twelve: 12,
  'छह': 6, 'छः': 6, 'आठ': 8, 'नौ': 9, 'ग्यारह': 11, 'बारह': 12,
}
const MEAL_CUE = ['nashta', 'nashte', 'nashtay', 'नाश्ता', 'नाश्ते', 'khana', 'khane', 'खाना', 'खाने', 'breakfast', 'lunch', 'dinner', 'meal', 'food']
const APART_CUE = ['saath nahi', 'sath nahi', 'saath mat', 'साथ नहीं', 'साथ मत', 'gap', 'गैप', 'apart', 'not with', 'door rakh', 'दूर रख']

/** Clock time from "saade chhe baje", "sava saat baje", "6:30", "7 baje". Hours as said (1–12). */
function clockIn(t: string): { h: number; m: number } | undefined {
  const d = /(?:^|\s)(\d{1,2})[:.](\d{2})(?:\s|$)/.exec(t)
  if (d) return { h: Number(d[1]), m: Number(d[2]) }
  const w = /(?:(saade|sade|साढ़े|sava|sawa|सवा|paune|पौने)\s+)?(\p{L}+|\d{1,2})\s+(?:baje|बजे|o'?clock)/u.exec(t)
  if (!w) return undefined
  const h = /^\d+$/.test(w[2]!) ? Number(w[2]) : HOUR_NUM[w[2]!]
  if (!h || h > 12) return undefined
  const q = w[1]
  if (!q) return { h, m: 0 }
  if (/^(saade|sade|साढ़े)$/.test(q)) return { h, m: 30 }
  if (/^(sava|sawa|सवा)$/.test(q)) return { h, m: 15 }
  return { h: h - 1 || 12, m: 45 }
}

/** "aadhe ghante", "ek ghanta", "15 minute", "half an hour" → minutes. */
function minutesIn(t: string): number | undefined {
  if (/(aadhe|adhe|aadha|adha|आधे|आधा)\s+(ghante|ghanta|घंटे|घंटा)|half an hour/.test(t)) return 30
  if (/(ek|one|an|एक)\s+(ghante|ghanta|घंटे|घंटा|hour)/.test(t)) return 60
  const m = /(\p{L}+|\d+)\s*(?:minute|minutes|min|मिनट)/u.exec(t)
  if (m) return /^\d+$/.test(m[1]!) ? Number(m[1]) : WORD_NUM[m[1]!]
  return undefined
}

/** "chaar ghante", "4 hours" → hours (for gaps between medicines). */
function hoursIn(t: string): number | undefined {
  const m = /(\p{L}+|\d+)\s*(?:ghante|ghanta|घंटे|घंटा|hours|hour|hrs)/u.exec(t)
  if (!m) return undefined
  const n = /^\d+$/.test(m[1]!) ? Number(m[1]) : HOUR_NUM[m[1]!]
  return n && n >= 1 && n <= 12 ? n : undefined
}

export interface OtherMedicine {
  name: string
  purpose: string
  nicknames: string[]
}

/** Which other medicine a clause names: by name, nickname or purpose ("calcium wali"). */
function otherNamed(clause: string, others: OtherMedicine[]): OtherMedicine | undefined {
  return others.find((o) => {
    const first = normalize(o.name).split(/\s+/)[0]!
    if (first.length >= 4 && clause.includes(first)) return true
    if (o.nicknames.some((n) => clause.includes(normalize(n)))) return true
    const p = canonicalOf(PURPOSES, o.purpose)[0]
    return !!p && canonicalOf(PURPOSES, clause).includes(p)
  })
}

/** Rule-based voice-note merge: only fields the chemist clearly said. */
export function mockMerge(card: Medicine, transcript: string, others: OtherMedicine[] = []): Partial<Medicine> {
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

  // "ye/yeh <purpose> ki/wali goli" names the medicine; another purpose ("calcium wali ke saath nahi") is about a different one.
  const intro = /(?:^|\s)(?:ye|yeh|यह|ये)\s+(\p{L}+)\s+(?:ki|की|wali|waali|वाली)/u.exec(t)
  const ownPurpose = canonicalOf(PURPOSES, card.purpose)[0]
  const introPurpose = intro ? canonicalOf(PURPOSES, intro[1]!)[0] : undefined
  const said = canonicalOf(PURPOSES, t)
  const purpose = introPurpose ?? (ownPurpose && said.includes(ownPurpose) ? ownPurpose : said[0])
  if (purpose) out.purpose = PURPOSE_LABEL[purpose] ?? purpose

  const nicks = [...t.matchAll(/(\p{L}+)\s+(?:wali|waali|वाली)/gu)].map((m) => m[1]!).filter((w) => !['ki', 'की', 'yeh', 'यह', 'ye', 'ये'].includes(w))
  const aboutThis = (w: string) => {
    const p = canonicalOf(PURPOSES, w)[0]
    return intro?.[1] === w || normalize(card.name).startsWith(w) || (!!p && (p === ownPurpose || p === introPurpose))
  }
  const found = nicks.find(aboutThis)
  // "ye thyroid ki goli hai" → "thyroid wali"
  const nn = found ? `${found} wali` : intro && introPurpose ? `${intro[1]} wali` : undefined
  if (nn && !card.nicknames.some((x) => normalize(x).includes(normalize(nn)))) out.nicknames = [...card.nicknames, nn]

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

  const dur = /(\p{L}+|\d+)\s*(?:din|days|day|दिन)/u.exec(t)
  const days = dur ? (/^\d+$/.test(dur[1]!) ? Number(dur[1]) : WORD_NUM[dur[1]!]) : undefined
  if (days) out.durationDays = days

  // ---- Rules (G5), clause by clause so "chaar ghante ka gap" isn't read as a meal gap ----
  const clauses = transcript.split(/[.,।;!?]+/).map(normalize).filter(Boolean)
  const slots = out.times ?? card.times
  clauses.forEach((c, i) => {
    const apart = hasAny(c, APART_CUE)
    const other = apart ? otherNamed(c, others.filter((o) => normalize(o.name) !== normalize(card.name))) : undefined
    if (other) {
      // "Calcium wali ke saath nahi, chaar ghante ka gap": the hours may come in the next clause.
      const hours = hoursIn(c) ?? (clauses[i + 1] ? hoursIn(clauses[i + 1]!) : undefined)
      if (hours) out.separateFrom = [...(out.separateFrom ?? []), { name: other.name, hours }]
      return
    }
    const time = clockIn(c)
    if (time) {
      // Which slot: the one named in the clause, else the card's only slot.
      const named = (Object.entries(TIMES_OF_DAY) as [TimeOfDay, string[]][]).filter(([, syns]) => hasAny(c, syns)).map(([k]) => k)
      const slot = named[0] ?? (slots.length === 1 ? slots[0] : undefined)
      if (slot) {
        const pm = slot !== 'morning' && time.h < 12 && !(slot === 'afternoon' && time.h === 12)
        const h = pm ? time.h + 12 : time.h === 12 && slot === 'morning' ? 0 : time.h
        out.clock = { ...out.clock, [slot]: `${String(h).padStart(2, '0')}:${String(time.m).padStart(2, '0')}` }
      }
    }
    if (hasAny(c, MEAL_CUE) && !apart) {
      const gap = minutesIn(c)
      if (gap) {
        out.mealGapMin = gap
        out.food ??= 'before' // "aadhe ghante baad nashta": the tablet comes first
      }
    }
    if (/(sharab|sharaab|daru|daaru|alcohol|drink|शराब|दारू)/.test(c) && /(nahi|nahin|mat|no|not|avoid|bilkul|नहीं|मत)/.test(c)) {
      out.warnings = [...new Set([...(out.warnings ?? []), 'no_alcohol' as const])]
    }
    if (/(poora|pura|पूरा|complete|finish)\s*(course|कोर्स)|course\s*(poora|pura|khatam|complete|पूरा|ख़त्म|खत्म)|(course|कोर्स).*(khatam|ख़त्म|खत्म)/.test(c)) {
      out.warnings = [...new Set([...(out.warnings ?? []), 'complete_course' as const])]
    }
  })
  return out
}

/** Sample chemist voice notes for mock STT on the chemist screen. */
export const SAMPLE_CHEMIST_NOTES: string[] = [
  'Yeh gas wali goli hai. Subah khali pet, nashte se pehle ek goli. Peeli goli, neeli strip.',
  'Yeh sugar wali goli hai. Ek goli subah nashte ke baad aur ek raat khane ke baad. Safed goli, laal strip.',
  'Yeh BP wali goli hai. Roz subah ek goli. Chhoti safed goli, laal strip.',
  'Yeh cholesterol wali hai. Raat ko sone se pehle ek goli. Gulabi goli, silver strip.',
  // Demo script (scenes 2 and 7)
  'Ye thyroid ki goli hai. Subah khali pet, saade chhe baje. Aadhe ghante baad nashta. Calcium wali ke saath nahi, chaar ghante ka gap rakhna.',
  'Teen din ki hai, roz raat ek. Poora course khatam karna.',
  'Ye calcium ki goli hai. Dopahar ko khane ke baad ek goli.',
]

/** The note the mock picker starts on for each medicine. */
export function sampleNoteFor(name: string): string {
  const n = normalize(name)
  const i = n.startsWith('thyronorm') ? 4 : n.startsWith('azithro') ? 5 : n.startsWith('calcium') ? 6 : n.startsWith('metformin') ? 1 : n.startsWith('amlodipine') ? 2 : n.startsWith('atorva') ? 3 : 0
  return SAMPLE_CHEMIST_NOTES[i]!
}

export const mockLlm: Llm = {
  async extractPrescription(_image, sample) {
    await new Promise((r) => setTimeout(r, 900))
    return structuredClone(MOCK_EXTRACTIONS[(sample ?? 'visit1') as SampleRx] ?? MOCK_EXTRACTIONS.visit1)
  },
  async mergeVoiceNote(card, transcript, others) {
    return mockMerge(card, transcript, others)
  },
  async interpret(input) {
    return mockInterpret(input)
  },
  async simpleExplanation(med, lang) {
    return mockSimpleExplanation(med, lang === 'hi' ? 'hi' : 'en')
  },
}
