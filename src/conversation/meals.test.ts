// Stage 1 of the demo-flow build: meals are not doses (G7). Test names reuse the checklist IDs.
import { describe, expect, it } from 'vitest'
import type { ConvState, DoseLogEntry, Meal, Medicine } from '../../shared/types'
import { visit1Medicines as visit1 } from '../domain/demo'
import { todayDoses } from '../domain/schedule'
import { istAt, istIso } from '../domain/time'
import { mockInterpret } from './mockInterpret'
import { runPipeline, type PipelineResult } from './pipeline'

const DATE = '2026-12-14'

function session(at: string, meals: Partial<Record<Meal, number>> = {}, log: Record<string, DoseLogEntry> = {}) {
  const meds = visit1()
  const now = istAt(DATE, at)
  let state: ConvState = { phase: 'idle', candidates: [], failures: 0 }
  const say = async (transcript: string): Promise<PipelineResult> => {
    const r = await runPipeline({
      transcript,
      state,
      medicines: meds,
      doses: todayDoses(meds, now, log),
      profileLang: 'hi',
      nowIso: istIso(now),
      interpret: async (i) => mockInterpret(i),
      meals,
      now,
    })
    for (const e of r.effects) if (e.type === 'meal') meals[e.meal] = now
    state = r.state
    return r
  }
  return { say, meds, meals }
}

const metformin = (ms: Medicine[]) => ms.find((m) => m.name === 'Metformin')!.id
const marked = (r: PipelineResult) => r.effects.filter((e) => e.type === 'mark_taken')

describe('G7 meals are not doses', () => {
  it('H4 khana kha liya logs a meal, not a dose', async () => {
    const s = session('13:00')
    const r = await s.say('Khana kha liya')
    expect(r.interpretation?.intent).toBe('meal_done')
    expect(marked(r)).toEqual([])
    expect(r.effects).toContainEqual({ type: 'meal', meal: 'lunch' })
  })

  it('H4 with nothing due after food, says so and marks nothing', async () => {
    const s = session('16:00', {}, { 'calcium-d3@2026-12-14T13:30': { status: 'taken', at: istAt(DATE, '13:35') } })
    const r = await s.say('Khana kha liya')
    expect(marked(r)).toEqual([])
    expect(r.reply.text).toContain('कोई दवा बाकी नहीं')
  })

  it.each([
    ['Nashta kar liya', 'breakfast'],
    ['breakfast ho gaya', 'breakfast'],
    ['lunch kar liya', 'lunch'],
    ['नाश्ता कर लिया', 'breakfast'],
  ])('H5 "%s" logs %s', async (text, meal) => {
    const s = session('07:20')
    const r = await s.say(text)
    expect(r.interpretation?.intent).toBe('meal_done')
    expect(r.effects).toContainEqual({ type: 'meal', meal })
    expect(marked(r)).toEqual([])
  })

  it('H5 after breakfast offers the after-food medicine, then "le li" marks it (scene 4.2–4.3)', async () => {
    const s = session('07:20')
    const r1 = await s.say('Nashta kar liya')
    expect(r1.reply.text).toBe('ठीक है। अब Metformin 500mg लीजिए: 1 गोली, खाने के बाद।')
    expect(r1.reply.text).not.toContain('Thyronorm') // empty-stomach medicine is not offered after a meal
    const r2 = await s.say('Le li')
    expect(marked(r2)).toEqual([{ type: 'mark_taken', medicineIds: [metformin(s.meds)], timeOfDay: undefined }])
    expect(r2.reply.text).toBe('ठीक है, Metformin 500mg — ली हुई दर्ज कर ली।')
  })

  it('H6 "maine kha liya" alone asks food or medicine', async () => {
    const s = session('07:20')
    const r1 = await s.say('Maine kha liya')
    expect(r1.interpretation?.intent).toBe('ate_unclear')
    expect(r1.reply.text).toBe('खाना या दवा?')
    expect(marked(r1)).toEqual([])
    const r2 = await s.say('Khana')
    expect(r2.interpretation?.intent).toBe('meal_done')
    expect(marked(r2)).toEqual([])
  })

  it('H6 answering "dawa" to "khana ya dawa?" goes to marking a medicine', async () => {
    const s = session('08:35')
    await s.say('Maine kha liya')
    const r = await s.say('Dawa')
    expect(r.interpretation?.intent).toBe('mark_taken')
  })

  it('H7 asking about an after-food medicine before breakfast asks whether breakfast is done', async () => {
    const s = session('08:20')
    const r1 = await s.say('Sugar wali abhi le loon?')
    expect(r1.reply.kind).toBe('confirm')
    const r2 = await s.say('Haan')
    expect(r2.reply.text).toContain('खाने के बाद')
    expect(r2.reply.text).toContain('नाश्ता हो गया?')
    const r3 = await s.say('Haan')
    expect(r3.effects).toContainEqual({ type: 'meal', meal: 'breakfast' })
    expect(r3.reply.text).toContain('अब Metformin 500mg लीजिए')
  })

  it('H7 does not ask once breakfast is logged', async () => {
    const s = session('08:20', { breakfast: istAt(DATE, '07:30') })
    await s.say('Sugar wali abhi le loon?')
    const r = await s.say('Haan')
    expect(r.reply.text).not.toContain('नाश्ता हो गया?')
  })

  it('a medicine taken "after breakfast" is still a dose: "nashte ke baad wali goli le li"', async () => {
    const s = session('08:40')
    const r = await s.say('Nashte ke baad wali goli le li')
    expect(r.interpretation?.intent).toBe('mark_taken')
  })

  it('emergency still wins over a meal phrase', async () => {
    const s = session('08:40')
    const r = await s.say('Khana kha liya, ab seene mein dard ho raha hai')
    expect(r.emergency).toBe(true)
  })
})
