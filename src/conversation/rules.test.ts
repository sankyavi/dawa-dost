// Stage 3: the chemist's rules (G5), times from the routine (G6) and alcohol answers (G11).
import { describe, expect, it } from 'vitest'
import type { ConvState, Medicine } from '../../shared/types'
import { draftFromExtraction, verifyCard } from '../domain/chemist'
import { MOCK_EXTRACTIONS, visit1Medicines as visit1 } from '../domain/demo'
import { DEFAULT_ROUTINE, deriveSchedule, todayDoses } from '../domain/schedule'
import { istAt, istIso } from '../domain/time'
import { mockMerge } from '../providers/llm/mock'
import { mockInterpret } from './mockInterpret'
import { runPipeline } from './pipeline'
import { R } from './replyBuilder'

const DATE = '2026-12-14'
const byName = (ms: Medicine[], n: string) => ms.find((m) => m.name === n)!

async function ask(text: string, meds: Medicine[] = visit1(), at = '18:00', state: ConvState = { phase: 'idle', candidates: [], failures: 0 }) {
  const now = istAt(DATE, at)
  return runPipeline({
    transcript: text, state, medicines: meds, doses: todayDoses(meds, now, {}), profileLang: 'hi', nowIso: istIso(now),
    interpret: async (i) => mockInterpret(i), meals: {}, now,
  })
}

describe('G6 times from the routine', () => {
  const r = DEFAULT_ROUTINE // breakfast 7:00, lunch 13:30, dinner 20:30, sleep 22:00
  it('after food is at the meal; before food is the gap earlier; night is half an hour before sleep', () => {
    expect(deriveSchedule({ times: ['morning', 'evening'], food: 'after' }, r)).toEqual(['07:00', '20:30'])
    expect(deriveSchedule({ times: ['morning'], food: 'before', mealGapMin: 45 }, r)).toEqual(['06:15'])
    expect(deriveSchedule({ times: ['morning'], food: 'before' }, r)).toEqual(['06:30'])
    expect(deriveSchedule({ times: ['night'], food: 'after' }, r)).toEqual(['21:30'])
  })
  it('an exact time from the chemist wins over the routine', () => {
    expect(deriveSchedule({ times: ['morning'], food: 'before', mealGapMin: 30, clock: { morning: '06:00' } }, r)).toEqual(['06:00'])
  })
  it('older data with no routine keeps the four fixed times', () => {
    expect(deriveSchedule({ times: ['morning', 'afternoon', 'evening', 'night'] })).toEqual(['08:30', '14:00', '20:30', '21:30'])
  })
  it('G-1 the demo day: Thyronorm 6:30, Metformin 7:00 and 20:30, Calcium 13:30', () => {
    const ms = visit1()
    expect(todayDoses(ms, istAt(DATE, '05:00'), {}).map((d) => `${d.time} ${byName(ms, ms.find((m) => m.id === d.medicineId)!.name).name}`)).toEqual([
      '06:30 Thyronorm', '07:00 Metformin', '13:30 Calcium + D3', '20:30 Metformin',
    ])
  })
  it('H1 the Thyronorm reminder says empty stomach, then when breakfast can be', () => {
    const thy = byName(visit1(), 'Thyronorm')
    expect(R.reminder([thy], 'hi')).toBe('दवा का समय: Thyronorm 50mcg, 1 गोली, खाली पेट। नाश्ता आधे घंटे बाद कीजिए। ले ली हो तो "ले ली" बोलिए।')
    expect(R.reminder([thy], 'en')).toBe('Time for your medicine: Thyronorm 50mcg, 1 tablet, on an empty stomach. Have breakfast half an hour later. Say "taken" when done.')
  })
  it('N1 "Thyroid wali goli kab leni hai?" gives 6:30, empty stomach', async () => {
    const meds = visit1()
    const r1 = await ask('Thyroid wali goli kab leni hai?', meds, '05:00')
    expect(r1.reply.kind).toBe('confirm') // the usual "do you mean…?" first
    const r = await ask('haan', meds, '05:00', r1.state)
    expect(r.reply.text).toBe('Thyronorm 50mcg: 1 गोली, सुबह 6:30, खाली पेट, नाश्ते से आधा घंटा पहले।')
  })
  it('N7 "When do I take my thyroid tablet?" in English', async () => {
    const meds = visit1()
    const r1 = await ask('When do I take my thyroid tablet?', meds, '05:00')
    const r = await ask('yes', meds, '05:00', r1.state)
    expect(r.reply.text).toBe('Thyronorm 50mcg: 1 tablet at 6:30 am, on an empty stomach, half an hour before breakfast.')
  })
})

describe('G5 the chemist\'s rules', () => {
  const card = () => draftFromExtraction(MOCK_EXTRACTIONS.visit1[1]!, [], 'm')
  it('D4 "Sharab bilkul nahi" is a no-alcohol warning', () => {
    expect(mockMerge(card(), 'Sharab bilkul nahi.').warnings).toEqual(['no_alcohol'])
  })
  it('scene 7.2 "Poora course khatam karna" is complete-the-course', () => {
    const azi = draftFromExtraction(MOCK_EXTRACTIONS.visit2[0]!, [], 'a')
    const p = mockMerge(azi, 'Teen din ki hai, roz raat ek. Poora course khatam karna.')
    expect(p.warnings).toEqual(['complete_course'])
    expect(p.durationDays).toBe(3)
  })
  it('a keep-apart rule needs a medicine that exists, and hours', () => {
    expect(mockMerge(card(), 'Calcium wali ke saath nahi, chaar ghante ka gap.').separateFrom).toBeUndefined()
    expect(mockMerge(card(), 'Calcium wali ke saath nahi.', [{ name: 'Calcium + D3', purpose: 'calcium', nicknames: [] }]).separateFrom).toBeUndefined()
  })
  it('"chaar ghante ka gap" is not a meal gap', () => {
    expect(mockMerge(card(), 'Chaar ghante ka gap rakhna.').mealGapMin).toBeUndefined()
  })
  it('D10 a warning chip with no note is kept through Verify, noted by the verifier', () => {
    const med = verifyCard({ ...card(), warnings: ['no_alcohol'] }, 'chemist', 'Ramesh Medicals', '2026-12-13T11:00:00+05:30', DEFAULT_ROUTINE)
    expect(med.warnings).toEqual(['no_alcohol'])
    expect(R.alcohol([med], 'hi')).toContain('केमिस्ट Ramesh Medicals')
  })
  it('a new prescription for a medicine on record keeps the chemist\'s warnings', () => {
    const met = byName(visit1(), 'Metformin')
    expect(draftFromExtraction(MOCK_EXTRACTIONS.visit1[1]!, [met], 'x').warnings).toEqual(['no_alcohol'])
  })
})

describe('G11 alcohol', () => {
  it('K1 names Metformin and Ramesh\'s note, then refers, with Call chemist', async () => {
    const r = await ask('Aaj shaadi mein jaana hai. Thodi drink le sakti hoon?')
    expect(r.reply.text).toBe('केमिस्ट Ramesh Medicals ने Metformin 500mg के साथ शराब मना लिखा है। बाकी बातें अपने डॉक्टर या केमिस्ट से पूछिए।')
    expect(r.reply.buttons).toContain('call_chemist')
    expect(r.reply.medicineIds).toEqual([byName(visit1(), 'Metformin').id])
  })
  it('K2 with no alcohol warning on record: the plain refer, never "it\'s fine"', async () => {
    const meds = visit1().map((m) => ({ ...m, warnings: [] }))
    const r = await ask('Thodi sharab le sakti hoon?', meds)
    expect(r.reply.text).toBe('यह अपने डॉक्टर या केमिस्ट से पूछिए।')
  })
  it.each(['Daru pee sakti hoon?', 'sharab le loon?', 'ek beer chalegi?', 'wine pee sakti hoon?', 'ek peg le loon?', 'दारू पी सकती हूँ?'])('K3 "%s" gets the same answer', async (text) => {
    const r = await ask(text)
    expect(r.reply.text).toContain('शराब मना लिखा है')
  })
  it.each(['Chai ke saath le sakti hoon?', 'doodh ke saath le loon?', 'pani ke saath drink kar loon?'])('K4 "%s" is not treated as alcohol', async (text) => {
    const r = await ask(text)
    expect(r.reply.text).not.toContain('शराब')
  })
  it('K5 in English', async () => {
    const r = await ask('Can I have a beer with my sugar tablet?')
    expect(r.reply.text).toBe('Chemist Ramesh Medicals noted: no alcohol with Metformin 500mg. For anything else, please ask your doctor or chemist.')
  })
  it('K6 an alcohol question has no effects: nothing is sent to the family', async () => {
    const r = await ask('Aaj shaadi mein jaana hai. Thodi drink le sakti hoon?')
    expect(r.effects).toEqual([])
  })
  it('emergency words still come first', async () => {
    const r = await ask('Sharab pee li, ab chakkar aa raha hai')
    expect(r.reply.kind).toBe('emergency')
  })
})
