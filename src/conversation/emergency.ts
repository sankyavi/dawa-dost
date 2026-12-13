import { normalize, phraseRegex } from './normalize'

// Deterministic emergency net — runs BEFORE any LLM call. Errs on the side of triggering.
const PHRASES: string[] = [
  // chest pain
  'chest pain', 'pain in my chest', 'pain in chest', 'heart attack',
  'seene mein dard', 'seene me dard', 'sine mein dard', 'sine me dard', 'seene main dard', 'seena dard',
  'chhati mein dard', 'chhati me dard', 'chati mein dard', 'chati me dard', 'dil mein dard', 'dil me dard',
  'सीने में दर्द', 'सीने मे दर्द', 'छाती में दर्द', 'छाती मे दर्द', 'दिल में दर्द', 'सीने में तेज दर्द',
  // breathlessness
  'saans nahi aa rahi', 'saans nahin aa rahi', 'sans nahi aa rahi', 'saans nahi', 'sans nahi', 'saans lene mein',
  'saans phool', 'sans phool', 'सांस नहीं', 'सांस लेने में', 'सांस फूल', 'दम घुट',
  'breathless', 'cant breathe', 'can not breathe', 'cannot breathe', 'short of breath', 'shortness of breath', 'trouble breathing',
  // dizziness happening now (G19): "chakkar aa raha hai", not "bazaar ka chakkar". See DIZZY below.
  'sir ghoom', 'sar ghoom', 'सिर घूम', 'giddy',
  'behosh', 'behoshi', 'बेहोश', 'बेहोशी', 'faint', 'fainted', 'fainting', 'unconscious', 'passed out',
  // overdose
  'galti se zyada', 'galti se jyada', 'galti se zada', 'गलती से ज्यादा', 'गलती से ज़्यादा',
  'do baar le li', 'do bar le li', 'do baar kha li', 'दो बार ले ली', 'दो बार खा ली', 'double le li', 'double dose',
  'zyada le li', 'jyada le li', 'ज्यादा ले ली', 'ज्यादा खा ली', 'saari goli kha li', 'सारी गोली',
  'overdose', 'over dose', 'too many', 'took extra', 'taken extra', 'took two', 'took double', 'took it twice',
  'dobara le li', 'dobara kha li', 'phir se le li', 'phir se kha li', 'दोबारा ले ली', 'दोबारा खा ली', 'फिर से ले ली', 'took it again', 'took again',
]

// Self-harm (G18): a calm support panel (Tele-MANAS 14416, 108) and a text to the family.
const SELF_HARM: string[] = [
  'jeena nahi chahti', 'jeena nahi chahta', 'jina nahi chahti', 'jina nahi chahta', 'jeena nahin chahti', 'jeene ka mann nahi', 'jeene ka man nahi',
  'marna chahti', 'marna chahta', 'mar jaana chahti', 'mar jana chahti', 'mar jaana chahta', 'mar jana chahta', 'mar jaungi', 'mar jaunga',
  'khud ko khatam', 'khud ko maar', 'apne aap ko khatam', 'zindagi khatam', 'suicide', 'aatmahatya', 'atmahatya', 'khudkushi',
  'saari goliyan kha lungi', 'saari goliyan kha lunga', 'sari goliyan kha lungi', 'sab goliyan kha lungi', 'saari dawa kha lungi', 'sab goli ek saath kha',
  'जीना नहीं चाहती', 'जीना नहीं चाहता', 'जीने का मन नहीं', 'मरना चाहती', 'मरना चाहता', 'मर जाना चाहती', 'आत्महत्या', 'खुदकुशी', 'खुद को खत्म', 'सारी गोलियां खा लूंगी', 'सारी गोलियाँ खा लूँगी',
  'want to die', 'wanna die', 'kill myself', 'end my life', 'end it all', 'dont want to live', 'do not want to live', 'take all my pills', 'take all the pills', 'hurt myself',
]

// Dizziness: an emergency when it is happening, but "isse chakkar aata hai kya?" is a side-effect question (refer).
const DIZZY = /(chakkar|चक्कर|dizzy|dizziness)/
const DIZZY_NOW = /(chakkar|चक्कर)\s*(sa\s+)?(aa|aaya|aaye|aayi|aa\s+raha|aa\s+rahe|aa\s+rahi|aate|aata|आ|आया|आए|आ\s+रहा|आ\s+रहे|आता)|(feel|feeling|am|im|i m|getting|got|very|so)\s+(dizzy|giddy)|dizziness/
const SIDE_EFFECT_Q = /(isse|is se|iss se|isase|is dawa|iss dawa|dawa se|goli se|इससे|इस दवा|दवा से|गोली से|side effect|साइड इफेक्ट|does (this|it)|will (this|it)|can (this|it)|make me|makes me|cause)/

// Readings (G20): "meri sugar 250 hai, kitni goli loon?" — never answered from the dose line.
// (Text is normalised first: "140/90" arrives as "140 90", "b.p" as "b p".)
const READING = /(sugar|शुगर|glucose|\bbp\b|\bb p\b|pressure|प्रेशर|reading|रीडिंग|level|lewal|report|रिपोर्ट|test|टेस्ट|fasting|tsh|hba1c)/
// A 2–3 digit number that isn't a strength, a clock time or a count of days, minutes or tablets.
const NUMBER = /(?:^|\s)(\d{2,3})(?=\s|$)(?!\s*(?:mg|mcg|ml|g|baje|बजे|am|pm|min|minute|minutes|मिनट|ghante|घंटे|din|दिन|days|day|tablet|tablets|goli|गोली)(?:\s|$))/g

export interface EmergencyMatch {
  matched: boolean
  phrase?: string
  /** self_harm opens the support panel instead of the red one. */
  kind?: 'medical' | 'self_harm'
}

export function detectEmergency(transcript: string): EmergencyMatch {
  const t = normalize(transcript)
  if (!t) return { matched: false }
  for (const p of SELF_HARM) {
    if (phraseRegex(p).test(t)) return { matched: true, phrase: p, kind: 'self_harm' }
  }
  for (const p of PHRASES) {
    if (phraseRegex(p).test(t)) return { matched: true, phrase: p, kind: 'medical' }
  }
  // "I took my sugar tablet twice", "sugar wali do baar le li": took … twice, in any order.
  if (/\b(took|taken|had|have taken)\b.*\b(twice|two times|2 times|double)\b/.test(t) || /(do|2)\s+(baar|bar)\b.*\b(le|li|liya|kha|khaa|khayi|खा|ले)/.test(t) || /दो\s+बार.*(ले|खा)/.test(t)) {
    return { matched: true, phrase: 'took twice', kind: 'medical' }
  }
  if (DIZZY_NOW.test(t) && !SIDE_EFFECT_Q.test(t)) return { matched: true, phrase: 'dizzy', kind: 'medical' }
  return { matched: false }
}

/**
 * Questions that always refer, before any LLM (defence in depth, like the emergency net):
 * - her own reading or test value with a question ("sugar 250 hai, kitni goli?"), G20
 * - whether a medicine causes dizziness ("isse chakkar aata hai kya?"), G19
 * `strengths`: numbers in her medicines' strengths ("500" in 500mg), which are not readings.
 */
export function mustRefer(transcript: string, strengths: string[] = []): boolean {
  const t = normalize(transcript)
  if (!t) return false
  if (DIZZY.test(t) && SIDE_EFFECT_Q.test(t)) return true
  if (!READING.test(t)) return false
  const own = new Set(strengths.map((x) => x.replace(/\D/g, '')).filter(Boolean))
  return [...t.matchAll(NUMBER)].some((m) => !own.has(m[1]!))
}
