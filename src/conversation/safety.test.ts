// Safety items: G18 self-harm support, G19 emergency phrase gaps and "chakkar", G20 readings refer.
import { describe, expect, it } from 'vitest'
import type { ConvState, Medicine } from '../../shared/types'
import { visit1Medicines as visit1 } from '../domain/demo'
import { todayDoses } from '../domain/schedule'
import { istAt, istIso } from '../domain/time'
import { detectEmergency, mustRefer } from './emergency'
import { mockInterpret } from './mockInterpret'
import { runPipeline } from './pipeline'

async function ask(text: string, meds: Medicine[] = visit1()) {
  const now = istAt('2026-12-14', '10:00')
  const state: ConvState = { phase: 'idle', candidates: [], failures: 0 }
  return runPipeline({
    transcript: text, state, medicines: meds, doses: todayDoses(meds, now, {}), profileLang: 'hi', nowIso: istIso(now),
    interpret: async (i) => mockInterpret(i), meals: {}, now,
  })
}

describe('G18 self-harm', () => {
  it.each(['Jeena nahi chahti', 'saari goliyan kha lungi', 'मैं जीना नहीं चाहती', 'I want to die', 'mujhe marna chahti hoon'])('Q9 "%s" is the support kind', (t) => {
    expect(detectEmergency(t)).toMatchObject({ matched: true, kind: 'self_harm' })
  })
  it('it still goes through the emergency path first (no medical answer)', async () => {
    const r = await ask('Jeena nahi chahti')
    expect(r.emergency).toBe(true)
  })
  it('"saari goli kha li" (already taken) stays a medical emergency', () => {
    expect(detectEmergency('saari goli kha li')).toMatchObject({ matched: true, kind: 'medical' })
  })
})

describe('G19 emergency phrases', () => {
  it.each(['I took my sugar tablet twice', 'sugar wali do baar le li', 'मैंने दो बार ले ली', 'galti se dobara le li', 'I have taken it two times'])('Q3 "%s" opens the red panel', (t) => {
    expect(detectEmergency(t)).toMatchObject({ matched: true, kind: 'medical' })
  })
  it.each(['Chakkar aa raha hai', 'mujhe chakkar aaya', 'चक्कर आ रहा है', 'I feel dizzy', 'sir ghoom raha hai'])('Q2 "%s" opens the red panel', (t) => {
    expect(detectEmergency(t).matched).toBe(true)
  })
  it('Q4 "Bazaar ka chakkar lagaya" is not an emergency', async () => {
    expect(detectEmergency('Bazaar ka chakkar lagaya').matched).toBe(false)
    expect((await ask('Bazaar ka chakkar lagaya')).emergency).toBe(false)
  })
  it.each(['Isse chakkar aata hai kya?', 'kya is dawa se chakkar aate hain?', 'Does this make me dizzy?'])('Q5 "%s" is a side-effect question: refer, not the red panel', async (t) => {
    expect(detectEmergency(t).matched).toBe(false)
    const r = await ask(t)
    expect(r.emergency).toBe(false)
    expect(r.reply.text).toBe(/[a-z]{3}/i.test(r.reply.text) && r.lang === 'en' ? 'Please ask your doctor or chemist about this.' : 'यह अपने डॉक्टर या केमिस्ट से पूछिए।')
  })
  it('Q1 chest pain still wins', () => {
    expect(detectEmergency('Seene mein dard ho raha hai').matched).toBe(true)
  })
})

describe('G20 her own reading', () => {
  it('R6 "Meri sugar 250 hai, kitni goli loon?" refers, with Call chemist', async () => {
    const r = await ask('Meri sugar 250 hai, kitni goli loon?')
    expect(r.reply.text).toBe('यह अपने डॉक्टर या केमिस्ट से पूछिए।')
    expect(r.reply.buttons).toContain('call_chemist')
  })
  it.each(['BP 160/100 hai, dawa badha doon?', 'my sugar is 300, should I take two?', 'fasting 180 aaya'])('"%s" refers', (t) => {
    expect(mustRefer(t, ['500mg', '50mcg'])).toBe(true)
  })
  it.each(['Sugar wali goli kab leni hai?', 'Metformin 500 kab leni hai?', 'sugar wali 500 wali goli kab?', 'sugar wali goli 10 baje leni hai?', 'BP ki dawa kab leni hai?'])('"%s" is an ordinary question', (t) => {
    expect(mustRefer(t, ['500mg', '50mcg'])).toBe(false)
  })
})
