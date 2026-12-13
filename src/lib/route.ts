// Three addresses: / (patient home), /medicines (list & history), /chemist (chemist mode).
// /chemist only works inside a chemist session started from the hand-over screen (G3): opening it
// directly, or reloading, lands on the patient's home. Inside a session the patient's screens can't
// be reached; leaving goes through the hand-back screen.
import { getApp, type PatientTab, type Role } from '../store/store'

const pathFor = (role: Role, tab: PatientTab): string => (role === 'chemist' ? '/chemist' : tab === 'history' ? '/medicines' : '/')

function fromPath(p: string): { role: Role; patientTab: PatientTab } {
  if (p.startsWith('/chemist') && getApp().chemistSession) return { role: 'chemist', patientTab: 'home' }
  if (p.startsWith('/medicines')) return { role: 'patient', patientTab: 'history' }
  return { role: 'patient', patientTab: 'home' }
}

const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')

export function initRoute(): void {
  if (typeof window === 'undefined') return
  if (location.pathname.startsWith('/chemist')) history.replaceState(null, '', '/') // never straight into chemist mode
  getApp().set(fromPath(location.pathname))
  addEventListener('popstate', () => {
    if (getApp().chemistSession) {
      // Back in chemist mode: stay, and ask first.
      history.pushState(null, '', '/chemist')
      getApp().set({ exitAsk: true })
      return
    }
    // After chemist mode has ended, Back to /chemist reopens nothing (F4).
    if (location.pathname.startsWith('/chemist')) history.replaceState(null, '', '/')
    getApp().set(fromPath(location.pathname))
  })
}

/** Patient screens only (chemist mode is entered and left through store/handoff). */
export function go(role: Role, patientTab: PatientTab = 'home'): void {
  if (getApp().chemistSession || role === 'chemist') return
  const p = pathFor(role, patientTab)
  if (location.pathname !== p) history.pushState(null, '', p)
  getApp().set({ role, patientTab })
  scrollTo({ top: 0, behavior: smooth() })
}

/** Used by store/handoff when a chemist session starts or ends. */
export function showChemist(on: boolean): void {
  const p = on ? '/chemist' : '/'
  if (typeof window !== 'undefined') {
    if (location.pathname !== p) history.pushState(null, '', p)
    scrollTo({ top: 0, behavior: smooth() })
  }
  getApp().set(on ? { role: 'chemist', chemistTab: 'upload' } : { role: 'patient', patientTab: 'home' })
}
