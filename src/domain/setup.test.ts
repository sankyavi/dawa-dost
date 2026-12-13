// Family setup form rules (G1): checklist A3–A5, A7.
import { describe, expect, it } from 'vitest'
import { DEFAULT_ROUTINE, blankPatient } from './demo'
import { normalizePhone, patientFromForm, setupErrors, type SetupForm } from './setup'

const good = (): SetupForm => ({
  name: 'Kamla Devi',
  age: '68',
  language: 'hi',
  familyName: 'Rahul',
  relation: 'son',
  familyPhone: '98765 43210',
  routine: { ...DEFAULT_ROUTINE },
  chemistName: '',
  chemistPhone: '',
})

describe('family setup form', () => {
  it('a complete form has no errors', () => {
    expect(setupErrors(good())).toEqual({})
  })

  it('A3 the chemist can be left blank', () => {
    const p = patientFromForm(good(), blankPatient())
    expect(setupErrors(good())).toEqual({})
    expect(p.chemist).toEqual({ name: '', phone: '' })
  })

  it.each(['987654321', '98765abcde', '12345 67890', ''])('A4 phone "%s" is an error', (phone) => {
    expect(setupErrors({ ...good(), familyPhone: phone }).familyPhone).toBeTruthy()
  })

  it.each([['+91 98765 43210'], ['09876543210'], ['9876543210']])('A4 phone "%s" is accepted and saved as +91…', (phone) => {
    expect(normalizePhone(phone)).toBe('+919876543210')
  })

  it('A4 a bad optional chemist phone is an error, an empty one is not', () => {
    expect(setupErrors({ ...good(), chemistPhone: '123' }).chemistPhone).toBeTruthy()
    expect(setupErrors({ ...good(), chemistPhone: '' }).chemistPhone).toBeUndefined()
  })

  it('A5 dinner earlier than lunch cannot be saved', () => {
    const e = setupErrors({ ...good(), routine: { ...DEFAULT_ROUTINE, lunch: '13:30', dinner: '12:00' } })
    expect(e.routine).toMatch(/order/)
  })

  it('A5 sleep before dinner cannot be saved either', () => {
    expect(setupErrors({ ...good(), routine: { ...DEFAULT_ROUTINE, sleep: '19:00' } }).routine).toBeTruthy()
  })

  it('A7 picking English saves English', () => {
    expect(patientFromForm({ ...good(), language: 'en' }, blankPatient()).language).toBe('en')
  })

  it('needs her name and a real age', () => {
    expect(setupErrors({ ...good(), name: '  ' }).name).toBeTruthy()
    expect(setupErrors({ ...good(), age: '0' }).age).toBeTruthy()
    expect(setupErrors({ ...good(), age: 'abc' }).age).toBeTruthy()
  })
})
