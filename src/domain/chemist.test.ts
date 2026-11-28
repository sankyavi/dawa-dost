import { describe, expect, it } from 'vitest'
import { MOCK_EXTRACTION, SAMPLE_CHEMIST_NOTES, mockMerge } from '../providers/llm/mock'
import { applyChanges, canVerify, diffMedicine, draftFromExtraction, upsertMedicine, verifyCard } from './chemist'
import { seedMedicines } from './seed'

const panto = () => draftFromExtraction(MOCK_EXTRACTION[3]!, seedMedicines(), 'd4')

describe('chemist flow', () => {
  it('extraction makes UNVERIFIED drafts linked to existing records by name', () => {
    const d = panto()
    expect(d.status).toBe('unverified')
    expect(d.linkedMedicineId).toBe('pantoprazole')
    expect(d.id).toBe('pantoprazole')
    expect(d.needsReview).toEqual(['food'])
    const fresh = draftFromExtraction({ ...MOCK_EXTRACTION[0]!, name: 'Telmisartan' }, seedMedicines(), 'd9')
    expect(fresh.linkedMedicineId).toBeUndefined()
    expect(fresh.id).toBe('d9')
  })

  it('a card with needs_review fields cannot be verified', () => {
    const check = canVerify(panto(), 'Ramesh')
    expect(check.ok).toBe(false)
    expect(check.problems.join()).toMatch(/food/)
    expect(canVerify({ ...panto(), needsReview: [] }, '').ok).toBe(false) // name required
  })

  it('voice note fills the unclear field, shows the diff, and clears needs_review', () => {
    const card = panto()
    const patch = mockMerge(card, SAMPLE_CHEMIST_NOTES[0]!)
    expect(patch.food).toBe('before')
    expect(patch.times).toEqual(['morning'])
    const changes = diffMedicine(card, patch)
    const fields = changes.map((c) => c.field)
    // Seeded Pantoprazole already has "gas wali" + yellow/blue look: only the unclear food field changes.
    expect(fields).toEqual(['food'])
    const blank = { ...card, nicknames: [], appearance: { tablet: '', strip: '' } }
    expect(diffMedicine(blank, mockMerge(blank, SAMPLE_CHEMIST_NOTES[0]!)).map((c) => c.field)).toEqual(
      expect.arrayContaining(['food', 'nicknames', 'tablet', 'strip']),
    )
    const next = applyChanges(card, patch, changes)
    expect(next.food).toBe('before')
    expect(next.appearance).toEqual({ tablet: 'yellow oval', strip: 'blue strip' })
    expect(next.needsReview).toEqual([])
    expect(canVerify(next, 'Ramesh').ok).toBe(true)
  })

  it('rejected changes are not applied', () => {
    const card = panto()
    const patch = mockMerge(card, SAMPLE_CHEMIST_NOTES[0]!)
    const next = applyChanges(card, patch, diffMedicine(card, patch).filter((c) => c.field !== 'food'))
    expect(next.food).toBe('any')
    expect(next.needsReview).toEqual(['food'])
  })

  it('"raat khane ke baad" maps to the evening (after-dinner) slot', () => {
    const met = seedMedicines()[0]!
    expect(mockMerge(met, SAMPLE_CHEMIST_NOTES[1]!).times).toEqual(['morning', 'evening'])
    expect(diffMedicine(met, mockMerge(met, SAMPLE_CHEMIST_NOTES[1]!)).map((c) => c.field)).not.toContain('times')
  })

  it('verifying replaces the linked record and records who verified it', () => {
    const card = { ...panto(), needsReview: [], food: 'before' as const }
    const med = verifyCard(card, 'chemist', ' Ramesh ', '2026-11-28T10:00:00+05:30')
    expect(med.status).toBe('verified')
    expect(med.verifiedBy).toEqual({ role: 'chemist', name: 'Ramesh', at: '2026-11-28T10:00:00+05:30' })
    expect('draftId' in med).toBe(false)
    const list = upsertMedicine(seedMedicines(), med)
    expect(list).toHaveLength(4)
    expect(list.find((m) => m.id === 'pantoprazole')?.status).toBe('verified')
  })
})
