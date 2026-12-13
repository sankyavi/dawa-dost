// Stage 4: course length (G10). Checklist J1–J7 and scene 7.
import { describe, expect, it } from 'vitest'
import type { ConvState, Medicine } from '../../shared/types'
import { mockInterpret } from '../conversation/mockInterpret'
import { runPipeline } from '../conversation/pipeline'
import { R } from '../conversation/replyBuilder'
import { draftFromExtraction, verifyCard } from './chemist'
import { MOCK_EXTRACTIONS } from './demo'
import { DEFAULT_ROUTINE, courseEnd, courseFinished, todayDoses } from './schedule'
import { istAt, istIso } from './time'

const verify = (card: Medicine, at: string) => verifyCard(card, 'chemist', 'Ramesh Medicals', at, DEFAULT_ROUTINE)
const azithro = (at = '2026-12-13T11:00:00+05:30') => verify(draftFromExtraction(MOCK_EXTRACTIONS.visit2[0]!, [], 'azi'), at)
const nightDoses = (m: Medicine, date: string) => todayDoses([m], istAt(date, '23:59'), {})

async function ask(text: string, meds: Medicine[], date: string, state: ConvState = { phase: 'idle', candidates: [], failures: 0 }) {
  const now = istAt(date, '12:00')
  return runPipeline({
    transcript: text, state, medicines: meds, doses: todayDoses(meds, now, {}), profileLang: 'hi', nowIso: istIso(now),
    interpret: async (i) => mockInterpret(i), meals: {}, now,
  })
}

describe('G10 course length', () => {
  it('J1 Azithromycin, 3 days, verified 13 Dec: reminders 13 to 15 Dec only', () => {
    const m = azithro()
    expect(m.startDate).toBe('2026-12-13')
    expect(m.schedule).toEqual(['21:30'])
    expect(['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'].map((d) => nightDoses(m, d).length)).toEqual([0, 1, 1, 1, 0])
  })

  it('verified at 11 pm, after the night dose: the course starts the next day, still 3 doses', () => {
    const m = azithro('2026-12-13T23:00:00+05:30')
    expect(m.startDate).toBe('2026-12-14')
    expect(courseEnd(m)).toBe('2026-12-16')
  })

  it('J2 day 2 shows "दिन 2 / 3"', () => {
    expect(nightDoses(azithro(), '2026-12-14')[0]!.courseDay).toEqual({ day: 2, of: 3 })
  })

  it('J3 day 3: "आज आख़िरी दिन है।" (scene 7.4)', () => {
    const m = azithro()
    expect(nightDoses(m, '2026-12-15')[0]!.courseDay).toEqual({ day: 3, of: 3 })
    expect(R.reminder([m], 'hi', [m])).toBe('दवा का समय: Azithromycin 500mg, 1 गोली, खाने के बाद। आज आख़िरी दिन है। ले ली हो तो "ले ली" बोलिए।')
    expect(R.reminder([m], 'en', [m])).toContain('Today is the last day.')
  })

  it('J4 "Khansi theek ho gayi, ye dawa band kar doon?" refers to the doctor or chemist', async () => {
    const r = await ask('Khansi theek ho gayi, ye dawa band kar doon?', [azithro()], '2026-12-14')
    expect(r.reply.text).toBe('यह अपने डॉक्टर या केमिस्ट से पूछिए।')
    expect(r.reply.buttons).toContain('call_chemist')
  })

  it('J5 day 4: gone from today, and the course is finished (15 Dec)', () => {
    const m = azithro()
    expect(nightDoses(m, '2026-12-16')).toEqual([])
    expect(courseEnd(m)).toBe('2026-12-15')
    expect(courseFinished(m, istAt('2026-12-15', '23:00'))).toBe(false)
    expect(courseFinished(m, istAt('2026-12-16', '00:30'))).toBe(true)
  })

  it('J5 asking about a finished course says it is over and refers, with no old times', async () => {
    const meds = [azithro()]
    const r1 = await ask('Infection wali goli kab leni hai?', meds, '2026-12-17')
    const r = r1.reply.kind === 'confirm' ? await ask('haan', meds, '2026-12-17', r1.state) : r1
    expect(r.reply.text).toBe('Azithromycin 500mg का कोर्स पूरा हो गया है। आगे के लिए अपने डॉक्टर या केमिस्ट से पूछिए।')
    expect(r.reply.text).not.toMatch(/\d:\d\d/)
  })

  it('J6 no duration: ongoing, a dose every day', () => {
    const ex = { ...MOCK_EXTRACTIONS.visit1[1]!, durationDays: undefined }
    const m = verify(draftFromExtraction(ex, [], 'met'), '2026-12-13T11:00:00+05:30')
    expect(courseEnd(m)).toBeUndefined()
    expect(nightDoses(m, '2027-03-01')).toHaveLength(2)
  })

  it('J7 the chemist extends to 5 days on day 2: the end moves, the start stays', () => {
    const m = azithro()
    const edited = verify({ ...m, durationDays: 5 }, '2026-12-14T10:00:00+05:30')
    expect(edited.startDate).toBe('2026-12-13')
    expect(courseEnd(edited)).toBe('2026-12-17')
    expect(nightDoses(edited, '2026-12-17')[0]!.courseDay).toEqual({ day: 5, of: 5 })
  })

  it('a new prescription for the same medicine starts a new course', () => {
    const old = azithro()
    const again = verify(draftFromExtraction(MOCK_EXTRACTIONS.visit2[0]!, [old], 'd2'), '2026-12-20T10:00:00+05:30')
    expect(again.id).toBe(old.id)
    expect(again.startDate).toBe('2026-12-20')
  })
})
