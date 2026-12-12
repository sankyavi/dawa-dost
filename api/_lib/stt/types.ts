export interface SttRequest {
  wav: Uint8Array // 16 kHz mono 16-bit WAV
  languages: string[] // app codes: hi, en, kn, ta, te
  vocabulary: string[] // medicine names and nicknames
}
export interface SttResponse {
  text: string
  language?: string
  confidence?: number
  provider: string
}
export interface SttEngine {
  name: 'sarvam'
  maxSeconds: number // longest audio one request may carry
  configured(): boolean
  transcribe(r: SttRequest): Promise<SttResponse>
}
export class EngineError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
