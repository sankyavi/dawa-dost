import type { Medicine, Patient } from '../../shared/types'
import { deriveSchedule } from './schedule'

// Fictional demo data. Phones are filled from /api/config (DEMO_* env vars) at load.
export const SEED_PATIENT: Patient = {
  id: 'p1',
  name: 'Kamla Devi',
  age: 68,
  language: 'hi',
  caregiver: { name: 'Raju', relation: 'son', phone: '' },
  chemist: { name: 'Ramesh Medicals', phone: '' },
}

const VERIFIED_AT = '2026-11-27T11:00:00+05:30'

export function seedMedicines(): Medicine[] {
  return [
    {
      id: 'metformin',
      name: 'Metformin',
      strength: '500mg',
      dose: '1 tablet',
      times: ['morning', 'evening'],
      schedule: deriveSchedule({ times: ['morning', 'evening'] }),
      food: 'after',
      purpose: 'sugar',
      nicknames: ['sugar wali goli'],
      appearance: { tablet: 'white round', strip: 'red strip' },
      photo: '/demo/meds/metformin.svg',
      recordingTranscript:
        'यह Metformin 500 है, शुगर की गोली। एक गोली सुबह नाश्ते के बाद, और एक रात खाने के बाद। खाली पेट मत लीजिए।',
      recordingIsSample: true,
      status: 'verified',
      verifiedBy: { role: 'chemist', name: 'Ramesh', at: VERIFIED_AT },
    },
    {
      id: 'amlodipine',
      name: 'Amlodipine',
      strength: '5mg',
      dose: '1 tablet',
      times: ['morning'],
      schedule: deriveSchedule({ times: ['morning'] }),
      food: 'any',
      purpose: 'blood pressure',
      nicknames: ['BP wali'],
      appearance: { tablet: 'small white round', strip: 'red strip' },
      photo: '/demo/meds/amlodipine.svg',
      recordingTranscript: 'यह Amlodipine 5 है, बीपी की गोली। रोज़ सुबह एक गोली। खाने से पहले या बाद, कोई फ़र्क नहीं।',
      recordingIsSample: true,
      status: 'verified',
      verifiedBy: { role: 'chemist', name: 'Ramesh', at: VERIFIED_AT },
    },
    {
      id: 'atorvastatin',
      name: 'Atorvastatin',
      strength: '10mg',
      dose: '1 tablet',
      times: ['night'],
      schedule: deriveSchedule({ times: ['night'] }),
      food: 'after',
      purpose: 'cholesterol',
      nicknames: ['cholesterol wali'],
      appearance: { tablet: 'pink oval', strip: 'silver strip' },
      photo: '/demo/meds/atorvastatin.svg',
      recordingTranscript: 'यह Atorvastatin 10 है, कोलेस्ट्रॉल के लिए। रात को खाने के बाद एक गोली।',
      recordingIsSample: true,
      status: 'verified',
      verifiedBy: { role: 'caregiver', name: 'Raju', at: VERIFIED_AT },
    },
    {
      id: 'pantoprazole',
      name: 'Pantoprazole',
      strength: '40mg',
      dose: '1 tablet',
      times: ['morning'],
      schedule: deriveSchedule({ times: ['morning'] }),
      food: 'before',
      purpose: 'acidity',
      nicknames: ['gas wali'],
      appearance: { tablet: 'yellow oval', strip: 'blue strip' },
      photo: '/demo/meds/pantoprazole.svg',
      status: 'unverified',
    },
  ]
}
