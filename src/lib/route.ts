// Three addresses: / (patient home), /medicines (list & history), /chemist (chemist flow).
// The chemist has its own address so the patient never sees the role switch (U2).
import { getApp, type PatientTab, type Role } from '../store/store'

const pathFor = (role: Role, tab: PatientTab): string => (role === 'chemist' ? '/chemist' : tab === 'history' ? '/medicines' : '/')

function fromPath(p: string): { role: Role; patientTab: PatientTab } {
  if (p.startsWith('/chemist')) return { role: 'chemist', patientTab: 'home' }
  if (p.startsWith('/medicines')) return { role: 'patient', patientTab: 'history' }
  return { role: 'patient', patientTab: 'home' }
}

export function initRoute(): void {
  if (typeof window === 'undefined') return
  getApp().set(fromPath(location.pathname))
  addEventListener('popstate', () => getApp().set(fromPath(location.pathname)))
}

export function go(role: Role, patientTab: PatientTab = 'home'): void {
  const p = pathFor(role, patientTab)
  if (location.pathname !== p) history.pushState(null, '', p)
  getApp().set({ role, patientTab })
  scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
