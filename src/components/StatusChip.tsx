import type { DoseStatus } from '../../shared/types'

const STYLE: Record<DoseStatus, { hi: string; en: string; cls: string }> = {
  upcoming: { hi: 'आने वाली', en: 'Upcoming', cls: 'bg-paper-2 text-ink-2' },
  due: { hi: 'अभी लें', en: 'Due now', cls: 'bg-saffron text-white' },
  taken: { hi: 'ले ली', en: 'Taken', cls: 'bg-accent text-paper' },
  snoozed: { hi: 'बाद में', en: 'Snoozed', cls: 'bg-saffron-soft text-ink' },
  unconfirmed: { hi: 'पुष्टि नहीं', en: 'Unconfirmed', cls: 'bg-danger-soft text-danger-2' },
  finished: { hi: 'ख़त्म', en: 'Refill asked', cls: 'bg-paper-2 text-ink' },
}

export function StatusChip({ status }: { status: DoseStatus }) {
  const s = STYLE[status]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-base font-bold whitespace-nowrap ${s.cls}`}>
      {status === 'taken' && <span aria-hidden>✓</span>}
      {s.hi} · {s.en}
    </span>
  )
}

export function VerifiedBadge({ verified, by }: { verified: boolean; by?: string }) {
  return verified ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-0.5 text-base font-bold text-accent-2">
      <span aria-hidden>✓</span> Verified{by ? ` · ${by}` : ''}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full border-2 border-dashed border-danger px-3 py-0.5 text-base font-bold text-danger-2">
      <span aria-hidden>!</span> Unverified
    </span>
  )
}
