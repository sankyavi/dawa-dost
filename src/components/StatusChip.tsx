import type { DoseStatus } from '../../shared/types'
import { t, useUiLang } from '../i18n/strings'

// Status by colour and shape (U4). Red is kept for the emergency panel only.
const TONE: Record<DoseStatus, string> = {
  upcoming: 'bg-accent-soft text-accent',
  due: 'bg-accent text-paper',
  taken: 'bg-ok-soft text-ok',
  snoozed: 'bg-saffron-soft text-ink',
  unconfirmed: 'bg-saffron-soft text-saffron',
  finished: 'bg-paper-2 text-ink',
}

export function StatusIcon({ status }: { status: DoseStatus }) {
  const base = 'grid h-7 w-7 shrink-0 place-items-center rounded-full text-base font-extrabold leading-none'
  if (status === 'taken' || status === 'finished') return <span aria-hidden className={`${base} bg-ok-soft text-ok`}>✓</span>
  if (status === 'unconfirmed') return <span aria-hidden className={`${base} bg-saffron-soft text-saffron ring-2 ring-saffron`}>?</span>
  if (status === 'due' || status === 'snoozed') return <span aria-hidden className={`${base} bg-accent text-paper`}>!</span>
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7 shrink-0 text-ink-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  )
}

export function StatusChip({ status }: { status: DoseStatus }) {
  const lang = useUiLang()
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-base font-bold whitespace-nowrap ${TONE[status]}`}>
      {status === 'taken' && <span aria-hidden>✓</span>}
      {t(`st_${status}`, lang)}
    </span>
  )
}

/** Chemist-facing by default (English); the patient's list passes her language. */
export function VerifiedBadge({ verified, by, lang = 'en' }: { verified: boolean; by?: string; lang?: 'hi' | 'en' }) {
  return verified ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-3 py-0.5 text-base font-bold text-ok">
      <span aria-hidden>✓</span> {t('verified', lang)}{by ? ` · ${by}` : ''}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border-2 border-dashed border-saffron bg-saffron-soft px-3 py-0.5 text-base font-bold text-saffron">
      <span aria-hidden>!</span> {t('unverified', lang)}
    </span>
  )
}
