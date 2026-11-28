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
  // dizziness / fainting
  'chakkar', 'चक्कर', 'dizzy', 'dizziness', 'giddy',
  'behosh', 'behoshi', 'बेहोश', 'बेहोशी', 'faint', 'fainted', 'fainting', 'unconscious', 'passed out',
  // overdose
  'galti se zyada', 'galti se jyada', 'galti se zada', 'गलती से ज्यादा', 'गलती से ज़्यादा',
  'do baar le li', 'do bar le li', 'do baar kha li', 'दो बार ले ली', 'दो बार खा ली', 'double le li', 'double dose',
  'zyada le li', 'jyada le li', 'ज्यादा ले ली', 'ज्यादा खा ली', 'saari goli kha li', 'सारी गोली',
  'overdose', 'over dose', 'too many', 'took extra', 'taken extra', 'took two', 'took double', 'took it twice',
]

export interface EmergencyMatch {
  matched: boolean
  phrase?: string
}

export function detectEmergency(transcript: string): EmergencyMatch {
  const t = normalize(transcript)
  if (!t) return { matched: false }
  for (const p of PHRASES) {
    if (phraseRegex(p).test(t)) return { matched: true, phrase: p }
  }
  return { matched: false }
}
