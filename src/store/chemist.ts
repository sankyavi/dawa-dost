// Chemist-side actions: extraction, drafts, voice notes, verification.
import type { Medicine, VerifierRole } from '../../shared/types'
import { draftFromExtraction, upsertMedicine, verifyCard, type DraftCard } from '../domain/chemist'
import { istIso } from '../domain/time'
import { putBlob } from '../lib/blobs'
import { uid } from '../lib/id'
import { blobToBase64, compressImage } from '../lib/image'
import { llm, stt, useRealStt } from '../providers'
import { SAMPLE_LOOKS, type SampleRx } from '../domain/demo'
import { INITIAL_CONV, demoNow, getApp } from './store'

export async function extractFromImage(file: Blob, sample?: SampleRx): Promise<string> {
  const img = await compressImage(file, 1600)
  const key = await putBlob(img, 'rx')
  const extracted = await llm().extractPrescription(await blobToBase64(img), sample)
  const existing = getApp().medicines
  const drafts = extracted.map((ex) => draftFromExtraction(ex, existing, uid(), getApp().patient.routine))
  // Demo prescriptions: new cards get the sample strip photo and look; the chemist checks both before verifying.
  if (sample)
    for (const d of drafts) {
      const look = SAMPLE_LOOKS[d.name.trim().toLowerCase()]
      if (look && !d.photo) Object.assign(d, { photo: look.photo, appearance: { tablet: look.tablet, strip: look.strip } })
    }
  getApp().set({ drafts })
  return key
}

export function updateDraft(card: DraftCard): void {
  getApp().set({ drafts: getApp().drafts.map((d) => (d.draftId === card.draftId ? card : d)) })
}

export function discardDraft(draftId: string): void {
  getApp().set({ drafts: getApp().drafts.filter((d) => d.draftId !== draftId) })
}

export function verifyAndSave(card: Medicine, role: VerifierRole, name: string): Medicine {
  const med = verifyCard(card, role, name, istIso(demoNow()), getApp().patient.routine)
  const s = getApp()
  const session = s.chemistSession
  s.set({
    medicines: upsertMedicine(s.medicines, med),
    // Remembered for the hand-back summary (G13).
    chemistSession: session ? { ...session, verifiedIds: [...session.verifiedIds, med.id], lastActive: demoNow() } : undefined,
    // Setup may leave the chemist blank (A3): the first chemist to verify fills it in.
    patient: role === 'chemist' && !s.patient.chemist.name ? { ...s.patient, chemist: { ...s.patient.chemist, name: med.verifiedBy!.name } } : s.patient,
    drafts: s.drafts.filter((d) => d.draftId !== (card as DraftCard).draftId),
    // A changed record invalidates any half-finished patient conversation.
    conv: INITIAL_CONV,
  })
  return med
}

export async function savePhoto(file: Blob): Promise<string> {
  return putBlob(await compressImage(file, 900, 0.8), 'photo')
}

/** Transcribe a chemist voice note. Mock mode uses the chosen sample text. */
export async function transcribeNote(audio: Blob | null, mockText: string): Promise<{ text: string; provider: string }> {
  if (!useRealStt()) return { text: mockText, provider: 'mock' }
  const meds = getApp().medicines
  const r = await stt().transcribe(audio, {
    expectedLanguages: ['hi', 'en'],
    vocabulary: [...new Set(meds.flatMap((m) => [m.name, ...m.nicknames]))],
  })
  // Never fall back to the sample note: the merge step would edit a real card from words nobody said.
  if (r.failed || !r.text.trim()) throw new Error('voice note not understood')
  return { text: r.text, provider: r.provider }
}

export async function mergeNote(card: Medicine, transcript: string): Promise<Partial<Medicine>> {
  const s = getApp()
  const others = [...s.drafts, ...s.medicines]
    .filter((m) => m.id !== card.id && m.name.trim().toLowerCase() !== card.name.trim().toLowerCase())
    .map((m) => ({ name: m.name, purpose: m.purpose, nicknames: m.nicknames }))
  return llm().mergeVoiceNote(card, transcript, others)
}
