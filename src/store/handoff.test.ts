// Setup, hand-off to the chemist and back (G1, G2, G3, G4, G13): checklist A1, A3, A6, A8, A9, B2, B6, B8, E2–E5.
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../providers/tts/webSpeech', () => ({ webSpeechTts: { speak: async () => undefined, stop: () => undefined, unlock: () => undefined } }))

const H = await import('./handoff')
const { getApp, setDemo, resetDemoData, loadDemoPatient, completeSetup } = await import('./store')
const { verifyAndSave } = await import('./chemist')
const { checkReminders } = await import('./scheduler')
const { MOCK_EXTRACTIONS, blankPatient } = await import('../domain/demo')
const { draftFromExtraction } = await import('../domain/chemist')
const { istAt } = await import('../domain/time')

const at = (hhmm: string, date = '2026-12-14') => setDemo({ offsetMs: istAt(date, hhmm) - Date.now() })

function setUpRahul() {
  resetDemoData()
  completeSetup({
    ...blankPatient(),
    name: 'Kamla Devi',
    age: 68,
    caregiver: { name: 'Rahul', relation: 'son', phone: '+919876543210' },
  })
}

/** The chemist verifies the visit-1 cards, as the chemist screen does. */
function verifyVisit1(n = 3) {
  const cards = MOCK_EXTRACTIONS.visit1.map((ex, i) => draftFromExtraction(ex, getApp().medicines, `d${i}`))
  getApp().set({ drafts: cards })
  for (const c of cards.slice(0, n)) verifyAndSave({ ...c, needsReview: [] }, 'chemist', 'Ramesh Medicals')
}

beforeEach(() => {
  setUpRahul() // resets the demo clock too
  at('10:00')
})

describe('family setup', () => {
  it('A1 a fresh install shows setup, not a seeded patient', () => {
    resetDemoData()
    expect(getApp().setupDone).toBe(false)
    expect(getApp().patient.name).toBe('')
    expect(getApp().medicines).toEqual([])
  })

  it('A9 Reset goes back to setup; Load demo patient gives Kamla with visit 1 verified', () => {
    resetDemoData()
    expect(getApp().setupDone).toBe(false)
    loadDemoPatient()
    const s = getApp()
    expect(s.setupDone).toBe(true)
    expect(s.patient.name).toBe('Kamla Devi')
    expect(s.medicines.map((m) => m.name)).toEqual(['Thyronorm', 'Metformin', 'Calcium + D3'])
    expect(s.medicines.every((m) => m.status === 'verified' && m.verifiedBy?.name === 'Ramesh Medicals')).toBe(true)
  })

  it('A6 setupDone and the patient are saved across reloads', async () => {
    const { PERSISTED_KEYS } = await import('./store')
    expect(PERSISTED_KEYS).toContain('setupDone')
    expect(PERSISTED_KEYS).toContain('patient')
  })

  it('A8 changing setup later keeps medicines verified', () => {
    loadDemoPatient()
    const before = getApp().medicines
    completeSetup({ ...getApp().patient, routine: { breakfast: '08:00', lunch: '13:00', dinner: '20:00', sleep: '22:00' } })
    const after = getApp().medicines
    expect(after.map((m) => [m.id, m.status, m.verifiedBy])).toEqual(before.map((m) => [m.id, m.status, m.verifiedBy]))
    // Meal-linked times move; the chemist's exact 6:30 for Thyronorm does not.
    expect(after.find((m) => m.name === 'Metformin')!.schedule).toEqual(['08:00', '20:00'])
    expect(after.find((m) => m.name === 'Calcium + D3')!.schedule).toEqual(['13:00'])
    expect(after.find((m) => m.name === 'Thyronorm')!.schedule).toEqual(['06:30'])
  })

  it('A3 a blank chemist is filled in at the first Verify', () => {
    H.startChemistSession()
    verifyVisit1(1)
    expect(getApp().patient.chemist.name).toBe('Ramesh Medicals')
  })
})

describe('hand-off to the chemist', () => {
  it('B1 the hand-over screen opens', () => {
    H.startHandoff()
    expect(getApp().handoff).toBe('give')
  })

  it('B2 Cancel goes back to her home with nothing changed', () => {
    const before = getApp().medicines
    H.startHandoff()
    H.cancelHandoff()
    expect(getApp().handoff).toBeUndefined()
    expect(getApp().chemistSession).toBeUndefined()
    expect(getApp().role).toBe('patient')
    expect(getApp().medicines).toBe(before)
  })

  it('B3 entering chemist mode starts a session', () => {
    H.startHandoff()
    H.startChemistSession()
    expect(getApp().role).toBe('chemist')
    expect(getApp().chemistSession).toBeTruthy()
    expect(getApp().handoff).toBeUndefined()
  })

  it('B6 5 minutes idle (demo clock) ends chemist mode; drafts stay unverified', async () => {
    H.startChemistSession()
    const draft = draftFromExtraction(MOCK_EXTRACTIONS.visit2[0]!, [], 'd9')
    getApp().set({ drafts: [draft] })
    at('10:04')
    H.checkChemistIdle()
    expect(getApp().chemistSession).toBeTruthy()
    at('10:06')
    H.checkChemistIdle()
    await Promise.resolve()
    expect(getApp().chemistSession).toBeUndefined()
    expect(getApp().role).toBe('patient')
    expect(getApp().drafts).toHaveLength(1)
    expect(getApp().medicines.some((m) => m.name === 'Azithromycin')).toBe(false)
  })

  it('B8 a reminder due in chemist mode is held until hand-back', async () => {
    loadDemoPatient()
    getApp().set({ started: true })
    at('07:01')
    H.startChemistSession()
    checkReminders()
    expect(getApp().reminder).toBeUndefined()
    H.requestHandBack()
    await H.finishHandBack()
    checkReminders()
    expect(getApp().reminder?.doseKeys.length).toBeGreaterThan(0)
  })
})

describe('hand back to the patient', () => {
  it('E2 cards still unverified: warn first, but allow it', () => {
    H.startChemistSession()
    verifyVisit1(2)
    expect(getApp().drafts).toHaveLength(1)
    H.requestHandBack()
    expect(getApp().handoff).toBe('unverified')
    H.confirmHandBack()
    expect(getApp().handoff).toBe('back')
  })

  it('E3 the spoken summary lists only the medicines verified in this session, in her language', async () => {
    loadDemoPatient()
    getApp().set({ sms: [] })
    H.startChemistSession()
    const card = draftFromExtraction(MOCK_EXTRACTIONS.visit2[0]!, getApp().medicines, 'd5')
    verifyAndSave({ ...card, needsReview: [] }, 'chemist', 'Ramesh Medicals')
    H.requestHandBack()
    await H.finishHandBack()
    const text = getApp().lastReply!.text
    expect(text).toContain('Ramesh Medicals ने 1 दवा जोड़ी है')
    expect(text).toContain('Azithromycin')
    expect(text).toContain('3 दिन')
    expect(text).not.toContain('Thyronorm')
    expect(getApp().role).toBe('patient')
  })

  it('E3 after visit 1: three medicines, reminders from tomorrow morning when the day is over', async () => {
    at('22:30')
    H.startChemistSession()
    verifyVisit1()
    H.requestHandBack()
    expect(getApp().handoff).toBe('back')
    await H.finishHandBack()
    const text = getApp().lastReply!.text
    expect(text).toMatch(/3 दवाइयाँ जोड़ी हैं: Thyronorm 50mcg, Metformin 500mg और Calcium \+ D3 500mg/)
    expect(text).toContain('कल')
  })

  it('E4 one SMS, to the family number only', async () => {
    getApp().set({ sms: [] })
    H.startChemistSession()
    verifyVisit1()
    H.requestHandBack()
    await H.finishHandBack()
    const sms = getApp().sms
    expect(sms).toHaveLength(1)
    expect(sms[0]!.to).toBe('+919876543210')
    expect(sms[0]!.body).toMatch(/^DawaDost: Ramesh Medicals added 3 medicines for Kamla Devi: Thyronorm 50mcg, Metformin 500mg, Calcium \+ D3 500mg\./)
  })

  it('E5 nothing added: says so, and no SMS', async () => {
    getApp().set({ sms: [] })
    H.startChemistSession()
    H.requestHandBack()
    await H.finishHandBack()
    expect(getApp().lastReply!.text).toBe('कोई नई दवा नहीं जोड़ी गई।')
    expect(getApp().sms).toHaveLength(0)
  })

  it('a medicine added at 1 pm has no "missed" 8:30 dose that day; it starts tomorrow', async () => {
    const { todayDoses } = await import('../domain/schedule')
    at('13:00')
    H.startChemistSession()
    verifyVisit1()
    const id = getApp().medicines.find((m) => m.name === 'Metformin')!.id
    const met = (when: number) => todayDoses(getApp().medicines, when, {}).filter((d) => d.medicineId === id).map((d) => d.time)
    expect(met(istAt('2026-12-14', '13:05'))).toEqual(['20:30'])
    expect(met(istAt('2026-12-15', '09:00'))).toEqual(['07:00', '20:30'])
  })

  it('Load demo patient: today\'s doses all count', async () => {
    const { todayDoses } = await import('../domain/schedule')
    loadDemoPatient() // resets the demo clock to now
    const now = istAt(new Date(Date.now() + 19_800_000).toISOString().slice(0, 10), '09:00')
    expect(todayDoses(getApp().medicines, now, {}).map((d) => d.time)).toEqual(['06:30', '07:00', '13:30', '20:30'])
  })

  it('F4 after hand-back no session is left to reopen', async () => {
    H.startChemistSession()
    H.requestHandBack()
    await H.finishHandBack()
    expect(getApp().chemistSession).toBeUndefined()
  })
})
