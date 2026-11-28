// Pure helpers for the chemist flow: extraction → draft cards, voice-note diffs, verification rules.
import type { ExtractedMedicine, Medicine, ReviewableField, TimeOfDay, VerifierRole } from '../../shared/types'
import { deriveSchedule } from './schedule'

export interface DraftCard extends Medicine {
  draftId: string
  /** Existing medicine with the same name — verifying replaces that record (keeps its id). */
  linkedMedicineId?: string
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function draftFromExtraction(ex: ExtractedMedicine, existing: Medicine[], draftId: string): DraftCard {
  const linked = existing.find((m) => sameName(m.name, ex.name))
  return {
    // Look, nicknames, photo and recording carry over from an existing record; the prescription
    // fields come from extraction. Always starts UNVERIFIED.
    id: linked?.id ?? draftId,
    draftId,
    linkedMedicineId: linked?.id,
    name: ex.name,
    strength: ex.strength,
    dose: ex.dose,
    times: ex.times,
    schedule: deriveSchedule(ex.times),
    food: ex.food,
    durationDays: ex.durationDays,
    purpose: ex.purpose,
    nicknames: linked?.nicknames ?? [],
    appearance: linked?.appearance ?? { tablet: '', strip: '' },
    photo: linked?.photo,
    recording: linked?.recording,
    recordingTranscript: linked?.recordingTranscript,
    recordingIsSample: linked?.recordingIsSample,
    status: 'unverified',
    needsReview: ex.needsReview,
  }
}

// ---------- Voice-note diff ----------
export type DiffField = 'strength' | 'dose' | 'times' | 'food' | 'purpose' | 'durationDays' | 'nicknames' | 'tablet' | 'strip'

export interface FieldChange {
  field: DiffField
  before: string
  after: string
}

const TIME_ORDER: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night']
const show = {
  times: (t: TimeOfDay[] | undefined) => TIME_ORDER.filter((x) => t?.includes(x)).join(', '),
  list: (l: string[] | undefined) => (l ?? []).join(', '),
  num: (n: number | undefined) => (n === undefined ? '' : `${n} days`),
}

/** Fields the voice note would fill or change, before they are saved. */
export function diffMedicine(card: Medicine, patch: Partial<Medicine>): FieldChange[] {
  const out: FieldChange[] = []
  const push = (field: DiffField, before: string, after: string) => {
    if (after && before.trim().toLowerCase() !== after.trim().toLowerCase()) out.push({ field, before, after })
  }
  if (patch.strength !== undefined) push('strength', card.strength, patch.strength)
  if (patch.dose !== undefined) push('dose', card.dose, patch.dose)
  if (patch.times !== undefined) push('times', show.times(card.times), show.times(patch.times))
  if (patch.food !== undefined) {
    // A field still flagged for review always counts as a change, even if the guessed value matches.
    const flagged = card.needsReview?.includes('food')
    if (flagged && patch.food === card.food) out.push({ field: 'food', before: `${card.food} (unclear)`, after: patch.food })
    else push('food', card.food, patch.food)
  }
  if (patch.purpose !== undefined) push('purpose', card.purpose, patch.purpose)
  if (patch.durationDays !== undefined) push('durationDays', show.num(card.durationDays), show.num(patch.durationDays))
  if (patch.nicknames !== undefined) push('nicknames', show.list(card.nicknames), show.list(patch.nicknames))
  if (patch.appearance?.tablet !== undefined) push('tablet', card.appearance.tablet, patch.appearance.tablet)
  if (patch.appearance?.strip !== undefined) push('strip', card.appearance.strip, patch.appearance.strip)
  return out
}

const REVIEW_FOR: Partial<Record<DiffField, ReviewableField>> = {
  strength: 'strength', dose: 'dose', times: 'times', food: 'food', purpose: 'purpose', durationDays: 'durationDays',
}

/** Apply accepted changes; fields the chemist has now stated are no longer "needs review". */
export function applyChanges(card: Medicine, patch: Partial<Medicine>, accepted: FieldChange[]): Medicine {
  const next: Medicine = { ...card, appearance: { ...card.appearance } }
  const cleared = new Set<ReviewableField>()
  for (const c of accepted) {
    switch (c.field) {
      case 'tablet':
        next.appearance.tablet = patch.appearance!.tablet!
        break
      case 'strip':
        next.appearance.strip = patch.appearance!.strip!
        break
      case 'nicknames':
        next.nicknames = patch.nicknames!
        break
      case 'times':
        next.times = patch.times!
        next.schedule = deriveSchedule(patch.times!)
        break
      default:
        ;(next as unknown as Record<string, unknown>)[c.field] = patch[c.field as keyof Medicine]
    }
    const r = REVIEW_FOR[c.field]
    if (r) cleared.add(r)
  }
  next.needsReview = (card.needsReview ?? []).filter((f) => !cleared.has(f))
  return next
}

// ---------- Verification ----------
export interface VerifyCheck {
  ok: boolean
  problems: string[]
}

export function canVerify(card: Medicine, verifierName: string): VerifyCheck {
  const problems: string[] = []
  if (card.needsReview?.length) problems.push(`Check the red fields: ${card.needsReview.join(', ')}`)
  if (!card.name.trim()) problems.push('Medicine name is missing')
  if (!card.strength.trim()) problems.push('Strength is missing')
  if (!card.dose.trim()) problems.push('Dose is missing')
  if (!card.times.length) problems.push('Pick at least one time of day')
  if (!card.purpose.trim()) problems.push('Purpose is missing')
  if (!verifierName.trim()) problems.push('Enter the verifier’s name')
  return { ok: problems.length === 0, problems }
}

export function verifyCard(card: Medicine, role: VerifierRole, name: string, atIso: string): Medicine {
  const { draftId: _d, linkedMedicineId: _l, ...rest } = card as DraftCard
  void _d
  void _l
  return {
    ...rest,
    schedule: deriveSchedule(card.times),
    needsReview: [],
    status: 'verified',
    verifiedBy: { role, name: name.trim(), at: atIso },
  }
}

/** Insert or replace by id. */
export function upsertMedicine(list: Medicine[], med: Medicine): Medicine[] {
  const i = list.findIndex((m) => m.id === med.id)
  if (i === -1) return [...list, med]
  const next = list.slice()
  next[i] = med
  return next
}
