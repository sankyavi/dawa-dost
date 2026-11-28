import type { Lang } from '../../shared/types'
import { normalize, words } from './normalize'

export type TemplateLang = 'hi' | 'en'

const HINDI_ROMAN = new Set([
  'hai', 'hain', 'kab', 'kya', 'kyaa', 'wali', 'wala', 'waali', 'ki', 'ka', 'ke', 'ko', 'mujhe', 'mera', 'meri', 'dawa',
  'dawai', 'davai', 'goli', 'leni', 'lena', 'lun', 'loon', 'sunao', 'nahi', 'nahin', 'haan', 'han', 'ji', 'abhi',
  'kaunsi', 'konsi', 'kaun', 'kis', 'kaam', 'woh', 'wo', 'ye', 'yeh', 'main', 'maine', 'mein', 'raha', 'rahi', 'li',
  'liya', 'sakti', 'sakta', 'hoon', 'hu', 'band', 'kar', 'phir', 'se', 'subah', 'raat', 'shaam', 'baad', 'pehle',
  'khatam', 'gayi', 'gaya', 'dard', 'seene', 'samjhaya', 'tha', 'thi', 'aur', 'bhi', 'kitni', 'chahiye', 'pehli',
  'doosri', 'dusri', 'theek', 'thik', 'accha', 'acha', 'sugar', 'bp',
])
const ENGLISH = new Set([
  'when', 'what', 'which', 'should', 'my', 'take', 'tablet', 'tablets', 'the', 'is', 'it', 'for', 'do', 'i', 'how',
  'much', 'many', 'medicine', 'medicines', 'now', 'can', 'stop', 'yes', 'no', 'please', 'took', 'taken', 'have',
  'later', 'finished', 'this', 'that', 'pill', 'play', 'recording', 'again', 'explain', 'simple', 'first', 'second',
  'one', 'red', 'white', 'strip', 'morning', 'night', 'chest', 'pain', 'about', 'tell', 'me', 'need', 'to', 'of',
])
// Words shared by both — don't count either way.
const NEUTRAL = new Set(['sugar', 'bp', 'red', 'white', 'strip', 'tablet', 'goli'])

export interface LangGuess {
  lang: Lang | 'unknown'
  confidence: number
}

export function detectLanguage(text: string): LangGuess {
  const t = text.trim()
  if (!t) return { lang: 'unknown', confidence: 0 }
  const count = (re: RegExp) => (t.match(re) ?? []).length
  const deva = count(/[ऀ-ॿ]/g)
  const kn = count(/[ಀ-೿]/g)
  const ta = count(/[஀-௿]/g)
  const te = count(/[ఀ-౿]/g)
  const scripts: [Lang, number][] = [['hi', deva], ['kn', kn], ['ta', ta], ['te', te]]
  const top = scripts.sort((a, b) => b[1] - a[1])[0]!
  if (top[1] >= 2) return { lang: top[0], confidence: 0.95 }

  const ws = words(normalize(t))
  let hi = 0
  let en = 0
  for (const w of ws) {
    if (NEUTRAL.has(w)) continue
    if (HINDI_ROMAN.has(w)) hi++
    else if (ENGLISH.has(w)) en++
  }
  if (hi === 0 && en === 0) return { lang: 'unknown', confidence: 0.3 }
  if (hi >= en) return { lang: 'hi', confidence: hi >= 2 || en === 0 ? 0.85 : 0.6 }
  return { lang: 'en', confidence: en >= 2 && hi === 0 ? 0.9 : 0.65 }
}

/** Pick the reply language (spec §7.7). Only hi/en have templates; kn/ta/te fall back to English. */
export function chooseReplyLang(
  guesses: { lang: Lang | 'unknown'; confidence: number }[],
  profile: Lang,
): TemplateLang {
  const toTemplate = (l: Lang): TemplateLang => (l === 'hi' ? 'hi' : 'en')
  for (const g of guesses) {
    if (g.lang !== 'unknown' && g.confidence >= 0.7) return toTemplate(g.lang)
  }
  return toTemplate(profile)
}
