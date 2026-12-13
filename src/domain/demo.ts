// Demo data for the team's demo script: the two sample prescriptions and the medicines they hold.
import type { ExtractedMedicine, Medicine, Patient, Routine } from '../../shared/types'
import { draftFromExtraction, verifyCard } from './chemist'
import { DEFAULT_ROUTINE } from './schedule'

export { DEFAULT_ROUTINE }

export type SampleRx = 'visit1' | 'visit2'

/** What the mock reads from /public/demo/prescription-<visit>.jpg. Thyronorm's food line is flagged for the chemist. */
export const MOCK_EXTRACTIONS: Record<SampleRx, ExtractedMedicine[]> = {
  visit1: [
    { name: 'Thyronorm', strength: '50mcg', dose: '1 tablet', times: ['morning'], food: 'before', purpose: 'thyroid', durationDays: 30, needsReview: ['food'] },
    { name: 'Metformin', strength: '500mg', dose: '1 tablet', times: ['morning', 'evening'], food: 'after', purpose: 'sugar', durationDays: 30, needsReview: [] },
    { name: 'Calcium + D3', strength: '500mg', dose: '1 tablet', times: ['afternoon'], food: 'after', purpose: 'calcium', durationDays: 30, needsReview: [] },
  ],
  visit2: [
    { name: 'Azithromycin', strength: '500mg', dose: '1 tablet', times: ['night'], food: 'after', purpose: 'infection', durationDays: 3, needsReview: [] },
  ],
}

/** Strip photo and look for the sample medicines (the chemist still checks them on the card). */
export const SAMPLE_LOOKS: Record<string, { photo: string; tablet: string; strip: string }> = {
  thyronorm: { photo: '/demo/meds/thyronorm.svg', tablet: 'small white round', strip: 'blue strip' },
  metformin: { photo: '/demo/meds/metformin.svg', tablet: 'white round', strip: 'red strip' },
  'calcium + d3': { photo: '/demo/meds/calcium-d3.svg', tablet: 'big white oval', strip: 'silver strip' },
  azithromycin: { photo: '/demo/meds/azithromycin.svg', tablet: 'white oval', strip: 'orange strip' },
}

/** What Ramesh adds in scene 2: Thyronorm's voice note and Metformin's "no alcohol" chip. */
const SCENE2_RULES: Record<string, Partial<Medicine>> = {
  thyronorm: { clock: { morning: '06:30' }, mealGapMin: 30, separateFrom: [{ name: 'Calcium + D3', hours: 4 }], nicknames: ['thyroid wali'] },
  metformin: { warnings: ['no_alcohol'] },
}

/** Visit 1 as verified by Ramesh Medicals after scene 2, with sample photos: the "Load demo patient" medicines. */
export function visit1Medicines(at = '2026-12-13T11:00:00+05:30', routine: Routine = DEFAULT_ROUTINE): Medicine[] {
  return MOCK_EXTRACTIONS.visit1.map((ex) => {
    const id = ex.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, '')
    const look = SAMPLE_LOOKS[ex.name.toLowerCase()]!
    const card = {
      ...draftFromExtraction(ex, [], id),
      photo: look.photo,
      appearance: { tablet: look.tablet, strip: look.strip },
      ...SCENE2_RULES[id],
      needsReview: [],
    }
    return verifyCard(card, 'chemist', 'Ramesh Medicals', at, routine)
  })
}

/** A fresh install: nobody set up yet. */
export function blankPatient(): Patient {
  return {
    id: 'p1',
    name: '',
    age: 0,
    language: 'hi',
    caregiver: { name: '', relation: 'son', phone: '' },
    chemist: { name: '', phone: '' },
    routine: { ...DEFAULT_ROUTINE },
  }
}

/** The demo script's family (fictional). Phones come from DEMO_* env vars when set. */
export function demoPatient(): Patient {
  return {
    id: 'p1',
    name: 'Kamla Devi',
    age: 68,
    language: 'hi',
    caregiver: { name: 'Rahul', relation: 'son', phone: '' },
    chemist: { name: 'Ramesh Medicals', phone: '' },
    routine: { ...DEFAULT_ROUTINE },
  }
}
