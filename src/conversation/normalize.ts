// Text normalisation + small multilingual lexicon (Hindi Devanagari, romanised Hindi, English).

export function normalize(s: string): string {
  return s
    .normalize('NFC')
    .toLowerCase()
    .replace(/़/g, '') // nukta: ज़ → ज
    .replace(/ँ/g, 'ं') // chandrabindu → anusvara: साँस → सांस
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const L = '[\\p{L}\\p{M}\\p{N}]'
const cache = new Map<string, RegExp>()

/** Phrase match on whole words (works for Devanagari, where \b does not). */
export function phraseRegex(phrase: string): RegExp {
  const p = normalize(phrase)
  let re = cache.get(p)
  if (!re) {
    const body = p
      .split(' ')
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s+')
    re = new RegExp(`(?<!${L})${body}(?!${L})`, 'u')
    cache.set(p, re)
  }
  return re
}

export function hasAny(text: string, phrases: readonly string[]): boolean {
  return phrases.some((p) => phraseRegex(p).test(text))
}

/** Index of the first word-match of any phrase, or -1. */
export function findAny(text: string, phrases: readonly string[]): number {
  let best = -1
  for (const p of phrases) {
    const m = phraseRegex(p).exec(text)
    if (m && (best === -1 || m.index < best)) best = m.index
  }
  return best
}

export function words(text: string): string[] {
  return text.split(' ').filter(Boolean)
}

// ---------- Lexicon ----------
export const PURPOSES: Record<string, string[]> = {
  sugar: ['sugar', 'shugar', 'suger', 'diabetes', 'diabetic', 'madhumeh', 'शुगर', 'सुगर', 'डायबिटीज', 'मधुमेह', 'शक्कर'],
  bp: ['bp', 'b p', 'blood pressure', 'pressure', 'bi pi', 'बीपी', 'बी पी', 'ब्लड प्रेशर', 'प्रेशर', 'रक्तचाप', 'hypertension'],
  cholesterol: ['cholesterol', 'cholestrol', 'colestrol', 'cholestrol', 'कोलेस्ट्रॉल', 'कोलेस्ट्रोल', 'कोलेस्ट्राल', 'कॉलेस्ट्रॉल', 'कोलेस्टेरोल'],
  acidity: ['acidity', 'gas', 'acid', 'एसिडिटी', 'गैस', 'तेजाब'],
  thyroid: ['thyroid', 'thyroied', 'thairoid', 'थायराइड', 'थाइरॉइड'],
  calcium: ['calcium', 'kalcium', 'कैल्शियम', 'haddi', 'हड्डी', 'bones', 'vitamin d'],
  infection: ['infection', 'antibiotic', 'khansi', 'khaansi', 'खांसी', 'खाँसी', 'cough', 'इन्फेक्शन'],
  pain: ['pain killer', 'painkiller', 'dard ki', 'दर्द की'],
}

export const COLORS: Record<string, string[]> = {
  red: ['red', 'laal', 'lal', 'लाल'],
  white: ['white', 'safed', 'safaid', 'sufaid', 'सफेद', 'सफ़ेद'],
  pink: ['pink', 'gulabi', 'गुलाबी'],
  silver: ['silver', 'chandi', 'सिल्वर', 'चांदी'],
  yellow: ['yellow', 'peeli', 'pili', 'peela', 'पीली', 'पीला'],
  blue: ['blue', 'neeli', 'nili', 'नीली', 'नीला'],
  green: ['green', 'hari', 'हरी', 'हरा'],
  orange: ['orange', 'narangi', 'नारंगी'],
  brown: ['brown', 'bhuri', 'भूरी'],
}

export const SHAPES: Record<string, string[]> = {
  round: ['round', 'gol', 'गोल'],
  oval: ['oval', 'lambi', 'लंबी', 'अंडाकार'],
  small: ['small', 'chhoti', 'choti', 'chotti', 'छोटी', 'छोटा'],
  big: ['big', 'large', 'badi', 'बड़ी', 'बडी'],
  capsule: ['capsule', 'कैप्सूल'],
}

export const STRIP_WORDS = ['strip', 'patta', 'patte', 'packet', 'pack', 'पत्ता', 'पत्ते', 'स्ट्रिप', 'पैकेट']
export const TABLET_WORDS = ['goli', 'golii', 'tablet', 'tab', 'pill', 'गोली', 'टैबलेट']

export const TIMES_OF_DAY: Record<'morning' | 'afternoon' | 'evening' | 'night', string[]> = {
  morning: ['subah', 'subha', 'savere', 'nashte', 'breakfast', 'morning', 'सुबह', 'सवेरे', 'नाश्ते'],
  afternoon: ['dopahar', 'dophar', 'afternoon', 'lunch', 'दोपहर'],
  evening: ['shaam', 'sham', 'evening', 'शाम'],
  night: ['raat', 'rat', 'night', 'dinner', 'sone se pehle', 'रात', 'सोने से पहले'],
}

/** Meals the patient may say she has eaten. */
export const MEAL_WORDS: Record<'breakfast' | 'lunch' | 'dinner', string[]> = {
  breakfast: ['nashta', 'naashta', 'nashte', 'breakfast', 'नाश्ता', 'नाश्ते'],
  lunch: ['lunch', 'dopahar ka khana', 'दोपहर का खाना'],
  dinner: ['dinner', 'raat ka khana', 'रात का खाना'],
}
/** Food in general (which meal comes from the clock). */
export const FOOD_WORDS = ['khana', 'khaana', 'खाना', 'roti', 'रोटी', 'meal', 'food', 'chai nashta']
/** "I ate / it's done" verbs. On their own they could mean food or a medicine. */
export const ATE_WORDS = [
  'kha liya', 'kha li', 'kha lee', 'khaa liya', 'kha chuki', 'kha chuka', 'खा लिया', 'खा ली', 'खा चुकी',
  'kar liya', 'kar li', 'kar chuki', 'कर लिया', 'कर ली', 'ho gaya', 'ho gayi', 'हो गया', 'हो गई', 'हो गयी',
  'ate', 'eaten', 'had my', 'had breakfast', 'had lunch', 'had dinner', 'done',
]
/** Words that make it about a medicine, not food. */
export const MED_WORDS = ['dawa', 'dawai', 'davai', 'goli', 'gooli', 'tablet', 'tab', 'medicine', 'capsule', 'दवा', 'दवाई', 'गोली', 'कैप्सूल']

/** Devanagari spellings of common medicine names (STT may return either script). */
export const NAME_VARIANTS: Record<string, string[]> = {
  metformin: ['मेटफॉर्मिन', 'मेटफोर्मिन', 'मेटफार्मिन', 'metphormin'],
  amlodipine: ['एम्लोडिपिन', 'अमलोडिपिन', 'एमलोडिपिन', 'अम्लोडिपिन', 'amlodipin', 'amlodepine'],
  atorvastatin: ['एटोरवास्टेटिन', 'एटोरवास्टैटिन', 'अटोरवास्टेटिन', 'atorva'],
  pantoprazole: ['पैंटोप्राजोल', 'पेंटोप्राजोल', 'पैन्टोप्राजोल', 'pantop', 'pan 40', 'pan d'],
}

/** word → canonical key, built once per table (O(1) lookups instead of re-normalising synonyms per word). */
const wordIndexCache = new WeakMap<Record<string, string[]>, Map<string, string>>()
export function wordIndex(table: Record<string, string[]>): Map<string, string> {
  let idx = wordIndexCache.get(table)
  if (!idx) {
    idx = new Map()
    for (const [key, syns] of Object.entries(table)) for (const s of [key, ...syns]) idx.set(normalize(s), key)
    wordIndexCache.set(table, idx)
  }
  return idx
}

/** Canonical concept for a free-text field (e.g. record.purpose "blood pressure" → "bp"). */
export function canonicalOf(table: Record<string, string[]>, text: string): string[] {
  const t = normalize(text)
  return Object.entries(table)
    .filter(([key, syns]) => hasAny(t, [key, ...syns]))
    .map(([key]) => key)
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[b.length]!
}
