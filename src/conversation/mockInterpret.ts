// Deterministic, rule-based interpret(). Used in mock mode and as the offline fallback.
import type { Interpretation, InterpretInput, Intent, MatchedOn, Meal, Medicine, TimeOfDay } from '../../shared/types'
import { detectEmergency } from './emergency'
import { detectLanguage } from './lang'
import {
  ATE_WORDS,
  COLORS,
  FOOD_WORDS,
  MEAL_WORDS,
  MED_WORDS,
  NAME_VARIANTS,
  PURPOSES,
  SHAPES,
  STRIP_WORDS,
  TABLET_WORDS,
  TIMES_OF_DAY,
  canonicalOf,
  findAny,
  hasAny,
  levenshtein,
  normalize,
  phraseRegex,
  wordIndex,
  words,
} from './normalize'

// ---------- Intent cue lists (checked in priority order) ----------
const OUT_OF_SCOPE = [
  'band kar', 'band kardu', 'band kar du', 'band kar sakti', 'band kar sakta', 'बंद कर', 'chhod', 'chod du', 'छोड़', 'छोड',
  'side effect', 'side effects', 'साइड इफेक्ट', 'nuksan', 'नुकसान', 'reaction',
  'bhool', 'bhul gayi', 'bhul gaya', 'भूल', 'miss ho', 'missed', 'forgot', 'miss a dose', 'skip',
  'badha', 'badhaa', 'बढ़ा', 'बढा', 'kam kar', 'कम कर', 'aadhi', 'आधी', 'half',
  'stop taking', 'can i stop', 'should i stop', 'stop this', 'increase', 'decrease', 'change the dose', 'change my dose',
  'pregnant', 'pregnancy',
  'instead', 'replace', 'substitute', 'dusri company', 'generic',
  'naya dard', 'new symptom', 'bukhar', 'बुखार', 'fever', 'khujli', 'खुजली', 'ulti', 'उल्टी', 'vomit', 'rash',
]
// Alcohol (G11): answered from the chemist's note, never with advice. Tea, milk and water are not alcohol.
const ALCOHOL = [
  'alcohol', 'sharab', 'sharaab', 'शराब', 'daru', 'daaru', 'दारू', 'beer', 'बियर', 'wine', 'वाइन', 'whisky', 'whiskey', 'व्हिस्की',
  'rum', 'vodka', 'peg', 'पेग', 'drink', 'drinks', 'ड्रिंक',
]
const NOT_ALCOHOL = ['pani', 'paani', 'पानी', 'water', 'juice', 'chai', 'चाय', 'tea', 'coffee', 'doodh', 'दूध', 'milk', 'nimbu']
const isAlcohol = (t: string) => hasAny(t, ALCOHOL) && !(hasAny(t, ['drink', 'drinks', 'ड्रिंक']) && !hasAny(t, ALCOHOL.filter((w) => !w.includes('drink') && w !== 'ड्रिंक')) && hasAny(t, NOT_ALCOHOL))

const REPLAY = [
  'sunao', 'suna do', 'sunaiye', 'सुनाओ', 'सुना दो', 'सुनाइए', 'recording', 'रिकॉर्डिंग', 'replay',
  'chemist ne jo', 'chemist ne kya', 'samjhaya tha', 'समझाया था', 'jo bataya tha', 'play the', 'play chemist', 'play my chemist',
  'what did the chemist say', 'chemist said',
]
const SIMPLE = [
  'aasan', 'asan', 'आसान', 'simple', 'simply', 'samjhao', 'samjha do', 'समझाओ', 'समझा दो', 'samjhaiye', 'समझाइए',
  'explain', 'what does it do', 'kya karti hai', 'क्या करती है',
]
const TAKEN = [
  'le li', 'le liya', 'le lee', 'li hai', 'kha li', 'kha liya', 'kha lee', 'ले ली', 'ले लिया', 'खा ली', 'खा लिया',
  'took', 'taken', 'have taken', 'i took', 'done taking', 'ho gayi', 'ho gaya',
]
const FINISHED = ['khatam', 'khtam', 'khattam', 'खत्म', 'ख़त्म', 'finished', 'ran out', 'run out', 'over ho gayi', 'refill', 'nahi bachi', 'नहीं बची']
const SNOOZE = ['baad mein', 'baad me', 'thodi der', 'बाद में', 'थोड़ी देर', 'later', 'snooze', 'remind me later', 'abhi nahi', 'not now']
const WHAT_NOW = [
  'abhi', 'ab kaunsi', 'अभी', 'अब कौन', 'now', 'right now', 'next', 'agli', 'अगली', 'aaj kaunsi', 'aaj ki dawa', 'आज की दवा',
  'what should i take', 'which medicine now', 'kaunsi dawa leni', 'konsi dawa leni', 'कौन सी दवा लेनी', 'कौनसी दवा',
]
const PURPOSE_Q = [
  'kis kaam', 'kis kam', 'kya kaam', 'किस काम', 'क्या काम', 'kisliye', 'kis liye', 'किसलिए', 'किस लिए', 'kiske liye', 'किसके लिए',
  'what is it for', 'what is this for', 'what is the', 'what for', 'purpose', 'why do i take', 'why am i taking', 'used for', 'kyon leni', 'kyu leni', 'क्यों',
]
const TIMING_Q = [
  'kab', 'कब', 'when', 'kitni', 'कितनी', 'kitne', 'how much', 'how many', 'time', 'samay', 'समय', 'waqt', 'vakt', 'वक्त',
  'kaise leni', 'कैसे लेनी', 'how to take', 'how do i take', 'how should i take', 'dose', 'खुराक', 'khurak',
]
const YES = ['haan', 'han', 'haa', 'ha', 'haanji', 'haan ji', 'ji haan', 'ji', 'हाँ', 'हां', 'हा', 'जी', 'जी हां', 'yes', 'yeah', 'yep', 'sahi', 'सही', 'theek hai', 'thik hai', 'ठीक है', 'ok', 'okay', 'correct', 'right', 'bilkul', 'बिल्कुल']
const NO = ['nahi', 'nahin', 'na', 'naa', 'नहीं', 'ना', 'no', 'nope', 'galat', 'गलत', 'wrong', 'not that', 'koi aur', 'कोई और']
const ORDINALS: [number, string[]][] = [
  [0, ['pehli', 'pahli', 'pehla', 'pahla', 'पहली', 'पहला', 'first', 'ek number', 'number ek', 'number one', 'option one', '1st', 'left']],
  [1, ['doosri', 'dusri', 'doosra', 'dusra', 'दूसरी', 'दूसरा', 'second', 'do number', 'number do', 'number two', 'option two', '2nd', 'right wali', 'right one']],
  [2, ['teesri', 'tisri', 'teesra', 'तीसरी', 'तीसरा', 'third', 'number teen', 'number three', '3rd']],
  [3, ['chauthi', 'चौथी', 'fourth', '4th']],
]
const ONLY_FILLER = new Set(['wali', 'wala', 'waali', 'goli', 'dawa', 'दवा', 'वाली', 'वाला', 'गोली', 'the', 'one', 'woh', 'wo', 'ye', 'yeh', 'वो', 'यह', 'ji', 'जी', 'please', 'hai', 'है'])

// ---------- Medicine matching ----------
interface MedMatch {
  ids: string[]
  matchedOn: MatchedOn[]
}

function nameMatches(text: string, m: Medicine): boolean {
  const name = normalize(m.name)
  const variants = [name, ...(NAME_VARIANTS[name] ?? [])]
  if (hasAny(text, variants)) return true
  // fuzzy: STT misspellings of long Latin names
  if (name.length >= 6) {
    return words(text).some((w) => w.length >= 5 && levenshtein(w, name) <= 2)
  }
  return false
}

function nicknameMatches(text: string, m: Medicine): boolean {
  return m.nicknames.some((n) => {
    const nn = normalize(n)
    return nn.length > 0 && phraseRegex(nn).test(text)
  })
}

function purposeMatches(text: string, m: Medicine): boolean {
  const medPurposes = canonicalOf(PURPOSES, m.purpose)
  if (medPurposes.length === 0) return hasAny(text, [m.purpose])
  return medPurposes.some((p) => hasAny(text, [p, ...(PURPOSES[p] ?? [])]))
}

interface AppearanceCue {
  kind: 'color' | 'shape'
  value: string
  target: 'strip' | 'tablet' | 'any'
}

function appearanceCues(text: string): AppearanceCue[] {
  const ws = words(text)
  const cues: AppearanceCue[] = []
  const colors = wordIndex(COLORS)
  const shapes = wordIndex(SHAPES)
  ws.forEach((w, i) => {
    const next = ws.slice(i + 1, i + 3).join(' ')
    const target: AppearanceCue['target'] = hasAny(next, STRIP_WORDS) ? 'strip' : hasAny(next, TABLET_WORDS) ? 'tablet' : 'any'
    const color = colors.get(w)
    if (color) cues.push({ kind: 'color', value: color, target })
    const shape = shapes.get(w)
    if (shape) cues.push({ kind: 'shape', value: shape, target: 'tablet' })
  })
  return cues
}

function appearanceMatches(cues: AppearanceCue[], m: Medicine): boolean {
  if (cues.length === 0) return false
  const strip = normalize(m.appearance.strip)
  const tablet = normalize(m.appearance.tablet)
  const inField = (field: string, cue: AppearanceCue) =>
    canonicalOf(cue.kind === 'color' ? COLORS : SHAPES, field).includes(cue.value)
  return cues.every((c) =>
    c.target === 'strip' ? inField(strip, c) : c.target === 'tablet' ? inField(tablet, c) : inField(strip, c) || inField(tablet, c),
  )
}

export function matchMedicines(transcript: string, medicines: Medicine[]): MedMatch {
  const text = normalize(transcript)
  const identity = new Map<string, Set<MatchedOn>>()
  const add = (id: string, on: MatchedOn) => {
    if (!identity.has(id)) identity.set(id, new Set())
    identity.get(id)!.add(on)
  }
  for (const m of medicines) {
    if (nameMatches(text, m)) add(m.id, 'name')
    if (nicknameMatches(text, m)) add(m.id, 'nickname')
    if (purposeMatches(text, m)) add(m.id, 'purpose')
  }
  const cues = appearanceCues(text)
  const byLook = cues.length ? medicines.filter((m) => appearanceMatches(cues, m)).map((m) => m.id) : []

  const idIds = [...identity.keys()]
  if (idIds.length > 0) {
    const both = byLook.length ? idIds.filter((id) => byLook.includes(id)) : []
    const ids = both.length ? both : idIds
    const on = new Set<MatchedOn>()
    ids.forEach((id) => identity.get(id)!.forEach((o) => on.add(o)))
    if (both.length) on.add('appearance')
    return { ids, matchedOn: [...on] }
  }
  if (byLook.length) return { ids: byLook, matchedOn: ['appearance'] }
  return { ids: [], matchedOn: [] }
}

export function timeOfDayIn(transcript: string): TimeOfDay | undefined {
  const text = normalize(transcript)
  let best: { t: TimeOfDay; i: number } | undefined
  for (const [t, syns] of Object.entries(TIMES_OF_DAY) as [TimeOfDay, string[]][]) {
    const i = findAny(text, syns)
    if (i >= 0 && (!best || i < best.i)) best = { t, i }
  }
  return best?.t
}

/** Only "kha" verbs are ambiguous on their own ("le li" is always a medicine). */
const KHA = ['kha liya', 'kha li', 'kha lee', 'khaa liya', 'kha chuki', 'kha chuka', 'खा लिया', 'खा ली', 'खा चुकी']
const TOOK_MED = ['le li', 'le liya', 'le lee', 'ले ली', 'ले लिया', 'took', 'taken']

export function mealIn(text: string): Meal | 'food' | undefined {
  for (const [meal, syns] of Object.entries(MEAL_WORDS) as [Meal, string[]][]) if (hasAny(text, syns)) return meal
  return hasAny(text, FOOD_WORDS) ? 'food' : undefined
}

/** "nashta kar liya", "khana kha liya": a meal, never a dose. */
export function isMealDone(text: string, matchedMedicine: boolean): boolean {
  return !!mealIn(text) && hasAny(text, ATE_WORDS) && !matchedMedicine && !hasAny(text, MED_WORDS) && !hasAny(text, TOOK_MED)
}

function ordinalIn(text: string): number | undefined {
  for (const [idx, syns] of ORDINALS) if (hasAny(text, syns)) return idx
  return undefined
}

function isShort(text: string, max = 4): boolean {
  return words(text).length <= max
}

// ---------- interpret ----------
export function mockInterpret(input: InterpretInput): Interpretation {
  const text = normalize(input.transcript)
  const lang = detectLanguage(input.transcript)
  const base = { language: lang.lang, languageConfidence: lang.confidence }
  const result = (intent: Intent, extra: Partial<Interpretation> = {}): Interpretation => ({
    ...base,
    intent,
    candidateMedicineIds: [],
    matchedOn: [],
    ...extra,
  })

  if (!text) return result('unclear')
  if (detectEmergency(text).matched) return result('emergency')

  const match = matchMedicines(text, input.medicines)
  const meds = { candidateMedicineIds: match.ids, matchedOn: match.matchedOn }
  const awaiting = input.state.phase === 'awaiting_confirmation' || input.state.phase === 'awaiting_choice'

  // Short replies while we're waiting on the patient.
  if (awaiting && isShort(text)) {
    const ord = ordinalIn(text)
    if (input.state.phase === 'awaiting_choice' && ord !== undefined) return result('choose_option', { optionIndex: ord })
    if (input.state.pendingIntent === 'ate_unclear') {
      if (hasAny(text, MED_WORDS) || hasAny(text, TOOK_MED)) return result('mark_taken')
      const meal = mealIn(text)
      if (meal) return result('meal_done', meal === 'food' ? {} : { meal })
    }
    if (match.ids.length === 0) {
      if (hasAny(text, NO)) return result('no')
      if (hasAny(text, YES)) return result('yes')
    }
  }

  if (isAlcohol(text)) return result('alcohol', meds)
  if (hasAny(text, OUT_OF_SCOPE)) return result('out_of_scope', meds)
  if (isMealDone(text, match.ids.length > 0)) {
    const meal = mealIn(text)
    return result('meal_done', meal && meal !== 'food' ? { meal } : {})
  }
  if (hasAny(text, KHA) && match.ids.length === 0 && !hasAny(text, MED_WORDS) && !hasAny(text, TOOK_MED)) return result('ate_unclear')
  if (hasAny(text, REPLAY)) return result('replay_recording', meds)
  if (hasAny(text, SIMPLE)) return result('simple_explanation', meds)
  if (hasAny(text, FINISHED)) return result('finished', meds)
  if (hasAny(text, TAKEN)) return result('mark_taken', { ...meds, timeOfDay: timeOfDayIn(text) })
  if (hasAny(text, SNOOZE)) return result('snooze', meds)
  if (hasAny(text, PURPOSE_Q)) return result('purpose', meds)
  if (hasAny(text, WHAT_NOW) && match.ids.length === 0) return result('what_now')
  if (hasAny(text, TIMING_Q)) return result('dose_timing', meds)

  if (awaiting && input.state.phase === 'awaiting_choice') {
    const ord = ordinalIn(text)
    if (ord !== undefined) return result('choose_option', { optionIndex: ord })
    if (match.ids.length) return result('choose_option', meds)
  }
  if (match.ids.length) {
    // A bare description ("BP wali") — most often a timing question.
    return result(input.state.phase === 'awaiting_choice' ? 'choose_option' : 'dose_timing', meds)
  }
  if (isShort(text, 3)) {
    if (hasAny(text, NO)) return result('no')
    if (hasAny(text, YES)) return result('yes')
  }
  // Pure filler is unclear too.
  if (words(text).every((w) => ONLY_FILLER.has(w))) return result('unclear')
  return result('unclear')
}
