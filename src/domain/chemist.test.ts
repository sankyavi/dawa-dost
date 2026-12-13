import { describe, expect, it } from 'vitest'
import { MOCK_EXTRACTION, SAMPLE_CHEMIST_NOTES, mockMerge, sampleNoteFor } from '../providers/llm/mock'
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
    // C11: "khali pet" with no minutes: the gap is still to fill before Verify.
    expect(next.needsReview).toEqual(['mealGap'])
    expect(canVerify(next, 'Ramesh').ok).toBe(false)
    expect(canVerify({ ...next, mealGapMin: 30, needsReview: [] }, 'Ramesh').ok).toBe(true)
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

describe('demo script prescriptions and notes (G14)', () => {
  it('C1 visit 1 reads into 3 new unverified cards; Thyronorm food is red', async () => {
    const { mockLlm } = await import('../providers/llm/mock')
    const ex = await mockLlm.extractPrescription('', 'visit1')
    const cards = ex.map((e, i) => draftFromExtraction(e, [], `d${i}`))
    expect(cards.map((c) => `${c.name} ${c.strength}`)).toEqual(['Thyronorm 50mcg', 'Metformin 500mg', 'Calcium + D3 500mg'])
    expect(cards.every((c) => c.status === 'unverified' && !c.linkedMedicineId)).toBe(true)
    // C11: empty stomach read, but no gap: food and minutes are both red.
    expect(cards[0]!.needsReview).toEqual(['food', 'mealGap'])
    expect(canVerify(cards[0]!, 'Ramesh').ok).toBe(false)
  })

  it('C1 visit 2 is the 3-day antibiotic', async () => {
    const { mockLlm } = await import('../providers/llm/mock')
    const [azi] = await mockLlm.extractPrescription('', 'visit2')
    expect(azi).toMatchObject({ name: 'Azithromycin', times: ['night'], durationDays: 3 })
  })

  it('scene 2.4 the Thyronorm note sets empty stomach and nickname "thyroid wali", not "calcium wali"', async () => {
    const { MOCK_EXTRACTIONS } = await import('./demo')
    const card = draftFromExtraction(MOCK_EXTRACTIONS.visit1[0]!, [], 't')
    const others = [{ name: 'Metformin', purpose: 'sugar', nicknames: [] }, { name: 'Calcium + D3', purpose: 'calcium', nicknames: [] }]
    const patch = mockMerge(card, sampleNoteFor('Thyronorm'), others)
    expect(patch.food).toBe('before')
    expect(patch.times).toEqual(['morning'])
    expect(patch.nicknames).toEqual(['thyroid wali'])
    expect(patch.purpose).toBe('thyroid')
    // G5 / D2 / D3: 6:30, 30 min before breakfast, 4 hours apart from Calcium + D3
    expect(patch.clock).toEqual({ morning: '06:30' })
    expect(patch.mealGapMin).toBe(30)
    expect(patch.separateFrom).toEqual([{ name: 'Calcium + D3', hours: 4 }])
    const changes = diffMedicine(card, patch)
    expect(changes.map((c) => c.field)).toEqual(expect.arrayContaining(['clock', 'food', 'mealGap', 'separateFrom', 'nicknames']))
    const next = applyChanges(card, patch, changes, { breakfast: '07:00', lunch: '13:30', dinner: '20:30', sleep: '22:00' })
    expect(next.needsReview).toEqual([])
    expect(next.schedule).toEqual(['06:30'])
    expect(canVerify(next, 'Ramesh').ok).toBe(true)
  })

  it('D5 "teen din ka course" sets 3 days (scene 7.2)', async () => {
    const { MOCK_EXTRACTIONS } = await import('./demo')
    const card = { ...draftFromExtraction(MOCK_EXTRACTIONS.visit2[0]!, [], 'a'), durationDays: undefined }
    const patch = mockMerge(card, sampleNoteFor('Azithromycin'))
    expect(patch.durationDays).toBe(3)
    expect(patch.times).toEqual(['night'])
  })
})
