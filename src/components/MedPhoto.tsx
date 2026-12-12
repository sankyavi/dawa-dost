import { useBlobUrl } from '../lib/useBlobUrl'
import type { Medicine } from '../../shared/types'

/** The whole strip is shown (object-contain on paper), so its printed name is never cut off (U6). */
export function MedPhoto({ med, className = '' }: { med: Medicine; className?: string }) {
  const url = useBlobUrl(med.photo)
  if (!url)
    return (
      <div className={`grid place-items-center bg-paper-2 text-ink-2 ${className}`} aria-hidden>
        <svg viewBox="0 0 24 24" className="h-1/2 w-1/2 opacity-50" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="12" r="2"/></svg>
      </div>
    )
  return <img src={url} alt={`${med.name} ${med.strength}: ${med.appearance.tablet}, ${med.appearance.strip}`} className={`bg-paper-2 object-contain ${className}`} />
}
