// Stage 3: missed-dose text to the family (G12). Checklist L1–L3, L6, L7.
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../providers/tts/webSpeech', () => ({ webSpeechTts: { speak: async () => undefined, stop: () => undefined } }))

const { checkMissedDoses } = await import('./scheduler')
const { getApp, loadDemoPatient } = await import('./store')
const { missedTexts, textDueAt } = await import('../domain/missed')
const { DEFAULT_ROUTINE, isLate, todayDoses, doseKey } = await import('../domain/schedule')
const { istAt } = await import('../domain/time')

const DATE = '2026-12-14'
const at = (hhmm: string, date = DATE) => istAt(date, hhmm)

beforeEach(() => {
  loadDemoPatient()
  getApp().set({
    started: true,
    sms: [],
    patient: { ...getApp().patient, caregiver: { name: 'Rahul', relation: 'son', phone: '+919876543210' } },
    // Everything before the evening was taken, so only the 20:30 Metformin is open.
    doseLog: Object.fromEntries(
      ['thyronorm@T06:30', 'metformin@T07:00', 'calcium-d3@T13:30'].map((k) => {
        const [id, t] = k.split('@T')
        return [doseKey(id!, DATE, t!), { status: 'taken' as const, at: at(t!) }]
      }),
    ),
  })
})

const metKey = doseKey('metformin', DATE, '20:30')
const familySms = () => getApp().sms.filter((m) => m.toLabel.startsWith('Family'))

describe('G12 missed-dose text', () => {
  it('L1 Metformin 20:30 unconfirmed: one SMS to Rahul at 21:30, and only once', async () => {
    await checkMissedDoses(at('21:29'))
    expect(familySms()).toHaveLength(0)
    await checkMissedDoses(at('21:30'))
    await checkMissedDoses(at('21:31'))
    const sms = familySms()
    expect(sms).toHaveLength(1)
    expect(sms[0]!.to).toBe('+919876543210')
    expect(sms[0]!.body).toBe("DawaDost: Kamla Devi hasn't confirmed the 8:30 pm Metformin 500mg dose. You may want to call.")
  })

  it('L2 taken at 21:10: no SMS', async () => {
    getApp().set({ doseLog: { ...getApp().doseLog, [metKey]: { status: 'taken', at: at('21:10') } } })
    await checkMissedDoses(at('21:30'))
    expect(familySms()).toHaveLength(0)
  })

  it('L3 taken at 22:00 after the SMS: taken, and shown as late', async () => {
    await checkMissedDoses(at('21:30'))
    getApp().set({ doseLog: { ...getApp().doseLog, [metKey]: { status: 'taken', at: at('22:00') } } })
    const d = todayDoses(getApp().medicines, at('22:01'), getApp().doseLog).find((x) => x.key === metKey)!
    expect(d.status).toBe('taken')
    expect(isLate(d)).toBe(true)
    expect(isLate({ scheduledAt: at('20:30'), confirmedAt: at('20:45') })).toBe(false)
  })

  it('L6 no family phone: nothing sent, and the log says why', async () => {
    getApp().set({ patient: { ...getApp().patient, caregiver: { name: 'Rahul', relation: 'son', phone: '' } } })
    await checkMissedDoses(at('21:30'))
    const [m] = familySms()
    expect(m!.status).toBe('failed')
    expect(m!.error).toMatch(/No family phone/)
  })

  it('a snoozed dose counts its hour from the snooze', () => {
    expect(textDueAt({ scheduledAt: at('20:30'), snoozedUntil: at('20:45') }, DEFAULT_ROUTINE).at).toBe(at('21:45'))
  })

  it('L7 after her bedtime: held until breakfast, one text for the night', () => {
    // A 21:30 night dose: its hour ends at 22:30, after sleep (22:00).
    const r = textDueAt({ scheduledAt: at('21:30') }, DEFAULT_ROUTINE)
    expect(r).toEqual({ at: at('07:00', '2026-12-15'), overnight: true })
  })

  it('L7 the morning text lists the night\'s doses', async () => {
    const meds = getApp().medicines.map((m) => (m.name === 'Metformin' ? { ...m, times: ['night' as const], schedule: ['21:30'] } : m))
    const nightKey = doseKey('metformin', DATE, '21:30')
    getApp().set({ medicines: meds })
    await checkMissedDoses(at('22:30'))
    await checkMissedDoses(at('06:59', '2026-12-15'))
    expect(familySms()).toHaveLength(0)
    await checkMissedDoses(at('07:00', '2026-12-15'))
    const sms = familySms()
    expect(sms).toHaveLength(1)
    expect(sms[0]!.body).toBe("DawaDost: Kamla Devi didn't confirm this dose overnight: 9:30 pm Metformin 500mg. You may want to call.")
    expect(getApp().familyAlerts).toContain(nightKey)
  })

  it('doses long past (app closed, clock jumped) are dropped, not texted late', () => {
    const texts = missedTexts(getApp().medicines, at('17:00'), {}, [], DEFAULT_ROUTINE)
    // 06:30 and 07:00 are over 3 hours old; only the 13:30 Calcium (text due 14:30) is still recent.
    expect(texts.flatMap((t) => t.doses.map((d) => d.time))).toEqual(['13:30'])
  })
})

describe('G10 through the scheduler', () => {
  it('scene 7.4 the day-3 reminder speaks the last-day line; day 4 has none', async () => {
    const { checkReminders } = await import('./scheduler')
    const { setDemo } = await import('./store')
    const { verifyCard, draftFromExtraction } = await import('../domain/chemist')
    const { MOCK_EXTRACTIONS } = await import('../domain/demo')
    const azi = verifyCard(draftFromExtraction(MOCK_EXTRACTIONS.visit2[0]!, [], 'azi'), 'chemist', 'Ramesh Medicals', '2026-12-13T11:00:00+05:30', DEFAULT_ROUTINE)
    getApp().set({ medicines: [azi], doseLog: {}, reminder: undefined, remindedKeys: [], turns: [] })
    setDemo({ offsetMs: at('21:31', '2026-12-15') - Date.now() })
    checkReminders()
    expect(getApp().reminder).toBeTruthy()
    expect(getApp().turns.at(-1)!.text).toContain('आज आख़िरी दिन है।')
    getApp().set({ reminder: undefined })
    setDemo({ offsetMs: at('21:31', '2026-12-16') - Date.now() })
    checkReminders()
    expect(getApp().reminder).toBeUndefined()
  })
})
