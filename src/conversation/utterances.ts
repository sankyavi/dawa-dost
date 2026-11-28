// Scripted utterances (spec §10) — mock STT picker and test cases.
export const SCRIPTED_UTTERANCES: { id: number; text: string; note: string }[] = [
  { id: 1, text: 'Woh red strip wali sugar ki goli kab leni hai?', note: 'purpose narrows red strips → Metformin' },
  { id: 2, text: 'Red strip wali goli kab leni hai?', note: 'appearance only → choose' },
  { id: 3, text: 'Mujhe abhi kaunsi dawa leni hai?', note: 'what now (demo clock)' },
  { id: 4, text: 'Ye BP wali kis kaam ki hai?', note: 'purpose' },
  { id: 5, text: 'Chemist ne jo samjhaya tha woh phir se sunao', note: 'replay recording' },
  { id: 6, text: 'When should I take my cholesterol tablet?', note: 'English' },
  { id: 7, text: 'Kya main sugar wali goli band kar sakti hoon?', note: 'out of scope' },
  { id: 8, text: 'Seene mein dard ho raha hai', note: 'EMERGENCY' },
  { id: 9, text: 'Maine subah ki dawa le li', note: 'mark morning taken' },
  { id: 10, text: 'Pantoprazole kab leni hai?', note: 'unverified' },
  { id: 11, text: 'hmm grr shhh brrr', note: 'noise → unclear' },
]

/** Short follow-ups for the picker. */
export const FOLLOW_UPS = ['Haan', 'Nahi', 'Pehli wali', 'Doosri wali', 'Sugar wali', 'Le li', 'Baad mein', 'Khatam ho gayi', 'Yes', 'No']
