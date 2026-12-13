import type { TimeOfDay, Meal } from '../../shared/types'
import type { TemplateLang } from './lang'

export type ReplyButton = 'play_recording' | 'simple_explanation' | 'call_chemist'
export type ReplyKind =
  | 'answer'
  | 'confirm'
  | 'choose'
  | 'unclear'
  | 'refer'
  | 'unverified'
  | 'info'
  | 'emergency'

export interface Reply {
  kind: ReplyKind
  text: string
  lang: TemplateLang
  /** Medicines whose photos accompany the reply. */
  medicineIds: string[]
  /** Tappable choices (medicine ids), in spoken order. */
  choices?: string[]
  buttons: ReplyButton[]
  yesNo?: boolean
  /** After repeated failures: show today's medicines as tappable photos + text input. */
  showFallback?: boolean
  /** Display only: the reply is the dose line, so the screen shows how much / when / how tiles
   *  for medicineIds[0], built from its verified record. */
  doseFacts?: boolean
}

export type Effect =
  | { type: 'mark_taken'; medicineIds: string[]; timeOfDay?: TimeOfDay }
  | { type: 'play_recording'; medicineId: string }
  | { type: 'simple_explanation'; medicineId: string }
  | { type: 'refill'; medicineId: string }
  | { type: 'emergency' }
  | { type: 'meal'; meal: Meal }
