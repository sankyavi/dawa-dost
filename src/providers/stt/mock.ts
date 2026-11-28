import { getApp } from '../../store/store'
import type { SpeechToText } from '../interfaces'

/** Mock STT: the mic still records (proves it works) but the text comes from the demo picker. */
export const mockStt: SpeechToText = {
  async transcribe() {
    await new Promise((r) => setTimeout(r, 350))
    return { text: getApp().demo.mockUtterance, provider: 'mock' }
  },
}
