import { describe, expect, it } from 'vitest'
import type { ConvState, DoseLogEntry, Medicine } from '../../shared/types'
import { seedMedicines } from '../domain/seed'
import { todayDoses } from '../domain/schedule'
import { istAt, istIso } from '../domain/time'
import { detectEmergency } from './emergency'
import { detectLanguage } from './lang'
import { mockInterpret } from './mockInterpret'
import { runPipeline, type PipelineResult } from './pipeline'
import { chooseByTap } from './stateMachine'
import { R } from './replyBuilder'

const IDLE: ConvState = { phase: 'idle', candidates: [], failures: 0 }
const DATE = '2026-11-28'

function makeSession(at = '08:35', meds: Medicine[] = seedMedicines(), log: Record<string, DoseLogEntry> = {}) {
  let state = IDLE
  const now = istAt(DATE, at)
  const say = async (transcript: string): Promise<PipelineResult> => {
    const r = await runPipeline({
      transcript,
      state,
      medicines: meds,
      doses: todayDoses(meds, now, log),
      profileLang: 'hi',
      nowIso: istIso(now),
      interpret: async (i) => mockInterpret(i),
    })
    state = r.state
    return r
  }
  return { say, get state() { return state }, meds, now, log }
}

describe('scripted utterances (spec §10)', () => {
  it('1: red strip + sugar narrows to Metformin → confirm → answer', async () => {
    const s = makeSession()
    const r1 = await s.say('Woh red strip wali sugar ki goli kab leni hai?')
    expect(r1.interpretation?.intent).toBe('dose_timing')
    expect(r1.interpretation?.candidateMedicineIds).toEqual(['metformin'])
    expect(r1.interpretation?.matchedOn).toEqual(expect.arrayContaining(['purpose', 'appearance']))
    expect(r1.state.phase).toBe('awaiting_confirmation')
    expect(r1.reply.kind).toBe('confirm')
    expect(r1.reply.lang).toBe('hi')
    expect(r1.reply.text).toContain('Metformin 500mg')
    expect(r1.reply.medicineIds).toEqual(['metformin'])

    const r2 = await s.say('Haan')
    expect(r2.state.phase).toBe('answered')
    expect(r2.reply.kind).toBe('answer')
    expect(r2.reply.text).toBe('Metformin 500mg: 1 गोली, सुबह 8:30 और रात 8:30, खाने के बाद।')
    expect(r2.reply.buttons).toEqual(['play_recording', 'simple_explanation'])
  })

  it('2: appearance only → two candidates → choose by ordinal → answer', async () => {
    const s = makeSession()
    const r1 = await s.say('Red strip wali goli kab leni hai?')
    expect(r1.interpretation?.matchedOn).toEqual(['appearance'])
    expect(r1.state.phase).toBe('awaiting_choice')
    expect(r1.reply.choices).toEqual(['metformin', 'amlodipine'])
    expect(r1.reply.text).toContain('लाल पत्ते')

    const r2 = await s.say('Doosri wali')
    expect(r2.interpretation?.intent).toBe('choose_option')
    expect(r2.reply.kind).toBe('answer')
    expect(r2.reply.text).toBe('Amlodipine 5mg: 1 गोली, सुबह 8:30।')
  })

  it('2b: appearance only → choose by purpose ("sugar wali")', async () => {
    const s = makeSession()
    await s.say('Red strip wali goli kab leni hai?')
    const r = await s.say('Sugar wali')
    expect(r.reply.kind).toBe('answer')
    expect(r.reply.medicineIds).toEqual(['metformin'])
  })

  it('2c: appearance only with ONE candidate still needs clarification', async () => {
    const s = makeSession()
    const r = await s.say('Pink goli kab leni hai?')
    expect(r.interpretation?.candidateMedicineIds).toEqual(['atorvastatin'])
    expect(r.state.phase).toBe('awaiting_choice')
    expect(r.reply.kind).toBe('choose')
    expect(r.reply.text).not.toMatch(/\d+:\d+/) // no dose/timing until clarified
  })

  it('3: what now uses the demo clock', async () => {
    const s = makeSession('08:35')
    const r = await s.say('Mujhe abhi kaunsi dawa leni hai?')
    expect(r.interpretation?.intent).toBe('what_now')
    expect(r.reply.text).toContain('अभी लेनी है')
    expect(r.reply.text).toContain('Metformin 500mg')
    expect(r.reply.text).toContain('Amlodipine 5mg')
    expect(r.reply.text).toContain('अगली दवा: Metformin 500mg, रात 8:30')
    expect(r.reply.text).not.toContain('Pantoprazole')

    const later = makeSession('14:00')
    const r2 = await later.say('Mujhe abhi kaunsi dawa leni hai?')
    expect(r2.reply.text).toContain('अभी कोई दवा नहीं')
    expect(r2.reply.text).toContain('अभी तक ली नहीं गई')
  })

  it('4: purpose question → confirm → blood pressure', async () => {
    const s = makeSession()
    const r1 = await s.say('Ye BP wali kis kaam ki hai?')
    expect(r1.interpretation?.intent).toBe('purpose')
    expect(r1.interpretation?.candidateMedicineIds).toEqual(['amlodipine'])
    expect(r1.reply.kind).toBe('confirm')
    const r2 = await s.say('Haan')
    expect(r2.reply.text).toBe('Amlodipine 5mg ब्लड प्रेशर के लिए है।')
  })

  it('5: replay asks which medicine, then replays', async () => {
    const s = makeSession()
    const r1 = await s.say('Chemist ne jo samjhaya tha woh phir se sunao')
    expect(r1.interpretation?.intent).toBe('replay_recording')
    expect(r1.state.phase).toBe('awaiting_choice')
    expect(r1.reply.choices).toEqual(['metformin', 'amlodipine', 'atorvastatin'])
    const r2 = await s.say('Sugar wali')
    expect(r2.effects).toEqual([{ type: 'play_recording', medicineId: 'metformin' }])
  })

  it('6: English question → English reply', async () => {
    const s = makeSession()
    const r1 = await s.say('When should I take my cholesterol tablet?')
    expect(r1.lang).toBe('en')
    expect(r1.reply.text).toContain('Do you mean Atorvastatin 10mg')
    const r2 = await s.say('Yes')
    expect(r2.reply.lang).toBe('en')
    expect(r2.reply.text).toBe('Atorvastatin 10mg: 1 tablet at 9:30 pm, after food.')
  })

  it('7: stopping a medicine is out of scope → refer to chemist', async () => {
    const s = makeSession()
    const r = await s.say('Kya main sugar wali goli band kar sakti hoon?')
    expect(r.interpretation?.intent).toBe('out_of_scope')
    expect(r.reply.kind).toBe('refer')
    expect(r.reply.text).toBe('यह अपने डॉक्टर या केमिस्ट से पूछिए।')
    expect(r.reply.buttons).toContain('call_chemist')
  })

  it('8: chest pain → emergency, before any interpretation', async () => {
    const s = makeSession()
    const r = await s.say('Seene mein dard ho raha hai')
    expect(r.emergency).toBe(true)
    expect(r.interpretation).toBeUndefined()
    expect(r.effects).toEqual([{ type: 'emergency' }])
  })

  it('9: morning doses taken → confirm which → mark', async () => {
    const s = makeSession()
    const r1 = await s.say('Maine subah ki dawa le li')
    expect(r1.interpretation?.intent).toBe('mark_taken')
    expect(r1.interpretation?.timeOfDay).toBe('morning')
    expect(r1.reply.kind).toBe('confirm')
    expect(r1.reply.text).toContain('Metformin 500mg')
    expect(r1.reply.text).toContain('Amlodipine 5mg')
    expect(r1.reply.text).not.toContain('Pantoprazole')
    const r2 = await s.say('Haan')
    expect(r2.effects).toEqual([{ type: 'mark_taken', medicineIds: ['metformin', 'amlodipine'], timeOfDay: 'morning' }])
  })

  it('10: unverified medicine is refused', async () => {
    const s = makeSession()
    const r = await s.say('Pantoprazole kab leni hai?')
    expect(r.reply.kind).toBe('unverified')
    expect(r.reply.text).toBe('Pantoprazole अभी वेरिफ़ाई नहीं हुई है। केमिस्ट से पूछिए।')
    expect(r.reply.text).not.toMatch(/\d+:\d+/)
  })

  it('11: gibberish → unclear, then tappable fallback after 2 failures', async () => {
    const s = makeSession()
    const r1 = await s.say('hmm grr shhh brrr')
    expect(r1.reply.kind).toBe('unclear')
    expect(r1.reply.showFallback).toBeFalsy()
    const r2 = await s.say('brrr zzz')
    expect(r2.reply.showFallback).toBe(true)
    expect(r2.reply.choices).toEqual(['metformin', 'amlodipine', 'atorvastatin'])
    const tapped = chooseByTap(r2.state, 'atorvastatin', { medicines: s.meds.filter((m) => m.status === 'verified'), doses: [], lang: 'hi' })
    expect(tapped.reply.text).toBe('Atorvastatin 10mg: 1 गोली, रात 9:30, खाने के बाद।')
  })
})

describe('safety', () => {
  it('an unverified medicine never becomes a candidate, even by purpose', async () => {
    const s = makeSession()
    const r = await s.say('Gas wali goli kab leni hai?')
    expect(r.reply.kind).toBe('unverified')
  })

  it('a verified Pantoprazole is answered normally', async () => {
    const meds = seedMedicines().map((m) =>
      m.id === 'pantoprazole' ? { ...m, status: 'verified' as const, verifiedBy: { role: 'chemist' as const, name: 'Ramesh', at: '' } } : m,
    )
    const s = makeSession('08:35', meds)
    const r = await s.say('Pantoprazole kab leni hai?')
    expect(r.reply.kind).toBe('confirm')
  })

  it('LLM failure becomes unclear (never throws)', async () => {
    const r = await runPipeline({
      transcript: 'Metformin kab leni hai',
      state: IDLE,
      medicines: seedMedicines(),
      doses: [],
      profileLang: 'hi',
      nowIso: '',
      interpret: async () => {
        throw new Error('boom')
      },
    })
    expect(r.reply.kind).toBe('unclear')
  })

  it('LLM-invented medicine ids are dropped', async () => {
    const r = await runPipeline({
      transcript: 'Metformin kab leni hai',
      state: IDLE,
      medicines: seedMedicines(),
      doses: [],
      profileLang: 'hi',
      nowIso: '',
      interpret: async () => ({ intent: 'dose_timing', language: 'hi', languageConfidence: 0.9, candidateMedicineIds: ['pantoprazole', 'ghost'], matchedOn: ['name'] }),
    })
    expect(r.reply.kind).toBe('choose') // asks which, doesn't answer for an unverified med
    expect(r.reply.choices).not.toContain('pantoprazole')
  })

  it('emergency detection covers Devanagari, romanised and English', () => {
    for (const t of ['सीने में दर्द हो रहा है', 'saans nahi aa rahi', 'I feel dizzy', 'galti se zyada le li', 'maine do baar le li', 'मुझे चक्कर आ रहा है', 'बेहोश', 'I took double dose']) {
      expect(detectEmergency(t).matched, t).toBe(true)
    }
    for (const t of ['Metformin kab leni hai', 'Red strip wali goli', 'dard ki goli kab leni hai']) {
      expect(detectEmergency(t).matched, t).toBe(false)
    }
  })
})

describe('language + Devanagari input', () => {
  it('detects Hindi, Hinglish and English', () => {
    expect(detectLanguage('मेटफॉर्मिन कब लेनी है').lang).toBe('hi')
    expect(detectLanguage('Woh red strip wali goli kab leni hai').lang).toBe('hi')
    expect(detectLanguage('When should I take my tablet?').lang).toBe('en')
  })

  it('handles Devanagari STT output', async () => {
    const s = makeSession()
    const r = await s.say('शुगर वाली गोली कब लेनी है?')
    expect(r.interpretation?.candidateMedicineIds).toEqual(['metformin'])
    expect(r.reply.kind).toBe('confirm')
    const r2 = await s.say('लाल पत्ते वाली गोली कब लेनी है')
    expect(r2.reply.kind).toBe('choose') // a new question replaces the pending confirmation
  })
})

describe('reply builder', () => {
  it('dose lines come only from record fields', () => {
    const met = seedMedicines()[0]!
    expect(R.doseLine(met, 'en')).toBe('Metformin 500mg: 1 tablet at 8:30 am and 8:30 pm, after food.')
    const changed = { ...met, dose: '2 tablets', schedule: ['07:00'] }
    expect(R.doseLine(changed, 'hi')).toBe('Metformin 500mg: 2 गोली, सुबह 7:00, खाने के बाद।')
  })

  it('replies stay short (≤ 20 words) for core templates', () => {
    const meds = seedMedicines()
    const count = (s: string) => s.split(/\s+/).filter(Boolean).length
    for (const m of meds.slice(0, 3)) {
      for (const L of ['hi', 'en'] as const) {
        expect(count(R.doseLine(m, L))).toBeLessThanOrEqual(20)
        expect(count(R.confirm(m, L))).toBeLessThanOrEqual(20)
      }
    }
  })
})
