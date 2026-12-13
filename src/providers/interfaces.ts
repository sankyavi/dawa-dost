import type { ExtractedMedicine, Interpretation, InterpretInput, Lang, Medicine } from '../../shared/types'

export interface SttContext {
  expectedLanguages: string[]
  vocabulary: string[] // medicine names + nicknames
}
export interface SttResult {
  text: string
  language?: string
  confidence?: number
  raw?: unknown
  provider: string
  /** The engine failed (network, key, quota); text is empty and must not be answered. */
  failed?: boolean
}
export interface SpeechToText {
  transcribe(audio: Blob | null, ctx: SttContext): Promise<SttResult>
}

export interface Llm {
  /** `sample`: which demo prescription the image is (mock mode reads it from a table). */
  extractPrescription(imageBase64: string, sample?: string): Promise<ExtractedMedicine[]>
  /** `others`: the rest of her medicines and cards, so a note can say "keep apart from calcium wali". */
  mergeVoiceNote(card: Medicine, transcript: string, others?: { name: string; purpose: string; nicknames: string[] }[]): Promise<Partial<Medicine>>
  interpret(input: InterpretInput): Promise<Interpretation>
  simpleExplanation(med: Medicine, lang: Lang): Promise<string>
}

export interface TextToSpeech {
  speak(text: string, lang: Lang): Promise<void>
  stop(): void
}

export interface Sms {
  send(to: string, body: string, toLabel: string): Promise<void>
}
