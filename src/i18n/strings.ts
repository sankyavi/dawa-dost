// Patient-facing labels in one language (U1). The patient sees her language only; Kannada, Tamil and
// Telugu patients get Hindi labels until those translations exist (the reply templates do the same).
import type { Lang } from '../../shared/types'
import { useApp } from '../store/store'

export type UiLang = 'hi' | 'en'
export const uiLang = (l: Lang): UiLang => (l === 'en' ? 'en' : 'hi')

const S = {
  hello: { hi: 'नमस्ते, {name} जी', en: 'Hello, {name}' },
  greet_morning: { hi: 'सुप्रभात', en: 'Good morning' },
  greet_afternoon: { hi: 'नमस्ते', en: 'Good afternoon' },
  greet_evening: { hi: 'नमस्ते', en: 'Good evening' },
  todayMeds: { hi: 'आज की दवाइयाँ', en: "Today's medicines" },
  progress: { hi: '{n} में से {k} ली', en: '{k} of {n} taken' },
  slot_morning: { hi: 'सुबह', en: 'Morning' },
  slot_afternoon: { hi: 'दोपहर', en: 'Afternoon' },
  slot_evening: { hi: 'शाम', en: 'Evening' },
  slot_night: { hi: 'रात', en: 'Night' },
  newRxQ: { hi: 'नई पर्ची मिली?', en: 'New prescription?' },
  newRxSub: { hi: 'आपके केमिस्ट जोड़ेंगे।', en: 'Your chemist adds it.' },
  navToday: { hi: 'आज', en: 'Today' },
  close: { hi: 'बंद करें', en: 'Close' },
  remSayShort: { hi: 'बोलिए “ले ली”', en: 'Say “taken”' },
  remLater2: { hi: '15 मिनट बाद', en: 'Later' },
  remEmpty2: { hi: 'दवा ख़त्म', en: 'Strip is empty' },
  setBy: { hi: '{who} ने बताया', en: 'Set by {who}' },
  checkedBy: { hi: '{who} ने पुष्टि की', en: 'Checked by {who}' },
  howMuch: { hi: 'कितनी', en: 'How much' },
  whenTile: { hi: 'कब', en: 'When' },
  howTile: { hi: 'कैसे', en: 'How' },
  hearAgain: { hi: 'फिर से सुनें', en: 'Hear again' },
  theirVoice: { hi: 'असली आवाज़', en: 'Their voice note' },
  newRxChip: { hi: 'नई पर्ची', en: 'New prescription' },
  privacy: { hi: 'केमिस्ट सिर्फ़ आपका नाम, उम्र और दवाइयाँ देखेंगे।', en: 'The chemist sees only your name, age and medicines.' },
  privacyMore: { hi: '{family} का नंबर या आपकी बातें नहीं।', en: "Not {family}'s number or your messages." },
  forChemist: { hi: 'केमिस्ट के लिए', en: 'For the chemist' },
  backTo: { hi: 'फ़ोन {name} जी को दें', en: 'Hand the phone back to {name}' },
  navAll: { hi: 'दवाइयाँ', en: 'All' },
  micAsk: { hi: 'बोलकर पूछें', en: 'Ask' },
  langShort: { hi: 'हिं · EN', en: 'EN · हिं' },
  switchLang: { hi: 'English', en: 'हिन्दी' },
  switchLangLabel: { hi: 'Switch to English', en: 'हिन्दी में बदलें' },
  takeNow: { hi: 'अभी लेनी है', en: 'Take now' },
  missed: { hi: 'छूट गई?', en: 'Missed?' },
  missedHint: { hi: 'ली थी तो बताइए। नहीं ली, तो दोगुनी मत लीजिए।', en: "Tell us if you took it. If not, don't take a double dose." },
  tookEarlier: { hi: 'ले ली थी', en: 'I took it' },
  tookBothEarlier: { hi: 'दोनों ले ली थीं', en: 'I took both' },
  laterToday: { hi: 'आज बाद में', en: 'Later today' },
  doneCount: { hi: '{n} ले लीं', en: '{n} taken' },
  taken: { hi: 'ले ली', en: 'Taken' },
  tookBoth: { hi: 'दोनों ले लीं', en: 'Took both' },
  tookAll: { hi: 'सब ले लीं', en: 'Took all' },
  undo: { hi: 'वापस लें', en: 'Undo' },
  noMeds: { hi: 'आज कोई वेरिफ़ाइड दवा नहीं।', en: 'No verified medicines today.' },
  allMeds: { hi: 'सारी दवाइयाँ', en: 'All medicines' },
  back: { hi: 'वापस', en: 'Back' },
  about: { hi: 'जानकारी', en: 'About' },
  // Status words (U4): never red; red is kept for emergencies.
  st_upcoming: { hi: 'आने वाली', en: 'Later' },
  st_due: { hi: 'अभी लें', en: 'Due now' },
  st_taken: { hi: 'ले ली', en: 'Taken' },
  st_snoozed: { hi: 'थोड़ी देर में', en: 'Snoozed' },
  st_unconfirmed: { hi: 'छूट गई?', en: 'Missed?' },
  st_finished: { hi: 'ख़त्म', en: 'Finished' },
  // Mic (step 5)
  micIdle: { hi: 'दबाकर बोलिए', en: 'Hold to talk' },
  micIdleSub: { hi: 'या एक बार दबाइए', en: 'or tap once' },
  micListening: { hi: 'बोलिए…', en: 'Speak…' },
  micRelease: { hi: 'छोड़ने पर भेजेंगे', en: 'Release to send' },
  micTapStop: { hi: 'रोकने के लिए दबाइए', en: 'Tap to stop' },
  micTranscribing: { hi: 'समझ रहा हूँ…', en: 'Understanding…' },
  micThinking: { hi: 'सोच रहा हूँ…', en: 'Thinking…' },
  micUnavailable: { hi: 'माइक नहीं मिला। लिखकर पूछिए।', en: 'Mic unavailable. Type instead.' },
  micAriaStart: { hi: 'दबाकर बोलिए', en: 'Hold to talk' },
  micAriaStop: { hi: 'सुनना बंद करें', en: 'Stop listening' },
  sttErr_network: { hi: 'इंटरनेट नहीं मिला। फिर से बोलिए।', en: 'No connection. Speak again.' },
  sttErr_server: { hi: 'आवाज़ सेवा अभी बंद है। लिखकर पूछिए।', en: 'Voice is down right now. Type instead.' },
  sttErr_too_long: { hi: 'बहुत लंबा था। छोटा सवाल बोलिए।', en: 'That was too long. Ask a shorter question.' },
  voiceDown: { hi: 'आवाज़ सेवा बंद है', en: 'Voice unavailable' },
  offline: { hi: 'ऑफ़लाइन', en: 'Offline mode' },
  // Typing
  typeInstead: { hi: 'लिखकर पूछें', en: 'Type instead' },
  typeLabel: { hi: 'अपना सवाल लिखिए', en: 'Type your question' },
  typePlaceholder: { hi: 'जैसे: sugar wali goli kab leni hai?', en: 'e.g. when do I take the sugar tablet?' },
  send: { hi: 'भेजें', en: 'Send' },
  // Answer
  heard: { hi: 'सुना', en: 'Heard' },
  typed: { hi: 'लिखा', en: 'Typed' },
  tapped: { hi: 'चुना', en: 'Tapped' },
  nothingHeard: { hi: '(कुछ सुनाई नहीं दिया)', en: '(nothing heard)' },
  repeat: { hi: 'दोबारा सुनें', en: 'Repeat' },
  chemistRecording: { hi: 'केमिस्ट की रिकॉर्डिंग', en: "Chemist's recording" },
  sampleRecording: { hi: 'नमूना (पढ़कर सुनाया)', en: 'sample (read aloud)' },
  simpleExplanation: { hi: 'आसान भाषा में', en: 'Simple explanation' },
  inSimpleWords: { hi: 'आसान भाषा में', en: 'In simple words' },
  callChemist: { hi: 'केमिस्ट को फ़ोन', en: 'Call chemist' },
  yes: { hi: 'हाँ', en: 'Yes' },
  no: { hi: 'ना', en: 'No' },
  textSize: { hi: 'अक्षर का आकार', en: 'Text size' },
  settings: { hi: 'जानकारी और अक्षर का आकार', en: 'About and text size' },
  // Reminder
  remTitle: { hi: 'दवा का समय', en: 'Time for your medicine' },
  remLater: { hi: 'बाद में (15 मिनट)', en: 'Later (15 min)' },
  remFinished: { hi: 'ख़त्म हो गई', en: 'Finished' },
  remSay: { hi: 'बोलिए: “ले ली”, “बाद में”, “ख़त्म हो गई”', en: 'Say: “taken”, “later” or “finished”' },
  // History
  allMedsTitle: { hi: 'सारी दवाइयाँ', en: 'All medicines' },
  timeline: { hi: 'आज का समय', en: "Today's timeline" },
  conversation: { hi: 'बातचीत', en: 'Conversation' },
  noConversation: { hi: 'अभी कोई बातचीत नहीं।', en: 'No conversation yet.' },
  you: { hi: 'आप', en: 'You' },
  forChemists: { hi: 'केमिस्ट के लिए', en: 'For chemists' },
  verified: { hi: 'वेरिफ़ाइड', en: 'Verified' },
  // New prescription and hand-off (G2, G3)
  newRx: { hi: 'नई पर्ची जोड़ें', en: 'Add new prescription' },
  emptyHome: {
    hi: 'अभी कोई दवा नहीं जुड़ी है। नई पर्ची मिले तो यह बटन दबाकर फ़ोन केमिस्ट को दीजिए।',
    en: 'No medicines added yet. When you get a new prescription, press this button and hand the phone to your chemist.',
  },
  giveTitle: { hi: 'फ़ोन केमिस्ट को दीजिए', en: 'Please hand the phone to your chemist' },
  giveHint: { hi: 'केमिस्ट आपकी नई पर्ची की दवाइयाँ जोड़कर जाँचेंगे।', en: 'Your chemist will add and check the medicines from your new prescription.' },
  backTitle: { hi: 'फ़ोन वापस {name} जी को दीजिए', en: 'Please hand the phone back to {name}' },
  ok: { hi: 'ठीक है', en: 'OK' },
  editSetup: { hi: 'परिवार की जानकारी बदलें', en: 'Edit family setup' },
  // Chemist's rules (G5, G11, G12)
  warn_no_alcohol: { hi: 'शराब मना', en: 'No alcohol' },
  warn_complete_course: { hi: 'पूरा कोर्स लेना है', en: 'Complete the course' },
  notedBy: { hi: '{who} ने लिखा', en: 'Noted by {who}' },
  takenLate: { hi: 'देर से ली, {time}', en: 'Taken late, {time}' },
  // Course length (G10)
  courseDay: { hi: 'दिन {day} / {of}', en: 'Day {day} of {of}' },
  courseUntil: { hi: '{date} तक', en: 'Until {date}' },
  courseFinished: { hi: 'कोर्स पूरा, {date}', en: 'Course finished {date}' },
  ongoing: { hi: 'चालू दवा', en: 'Ongoing' },
  unverified: { hi: 'वेरिफ़ाइड नहीं', en: 'Unverified' },
} satisfies Record<string, Record<UiLang, string>>

export type StringKey = keyof typeof S

const ORD: Record<UiLang, string[]> = {
  hi: ['पहली', 'दूसरी', 'तीसरी', 'चौथी', 'पाँचवीं'],
  en: ['1st', '2nd', '3rd', '4th', '5th'],
}
export const ordinal = (i: number, lang: UiLang): string => ORD[lang][i] ?? String(i + 1)

export function t(key: StringKey, lang: UiLang, vars: Record<string, string | number> = {}): string {
  return S[key][lang].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
}

export function useUiLang(): UiLang {
  return useApp((s) => uiLang(s.patient.language))
}

/** `const tr = useT(); tr('taken')` — labels in the patient's language. */
/**
 * Bilingual label (design system): the patient's language first, English after a middle dot, so a
 * son or daughter can help. English UI shows English only.
 */
export function bi(key: StringKey, lang: UiLang, vars: Record<string, string | number> = {}): string {
  const en = t(key, 'en', vars)
  if (lang === 'en') return en
  const hi = t(key, 'hi', vars)
  return hi === en ? hi : `${hi} · ${en}`
}

export function useT(): (key: StringKey, vars?: Record<string, string | number>) => string {
  const lang = useUiLang()
  return (key, vars) => t(key, lang, vars)
}

/** The disclaimer stays in both languages, once, behind the "i" button. */
export const DISCLAIMER = {
  hi: 'दवादोस्त आपकी वेरिफ़ाइड पर्ची समझाता है। यह आपके डॉक्टर की जगह नहीं लेता।',
  en: 'DawaDost explains your verified prescription. It does not replace your doctor.',
}
