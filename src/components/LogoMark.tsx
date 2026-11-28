// Hoisted static SVG (rendering-hoist-jsx): one definition, reused everywhere.
const CROSS = (
  <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="currentColor" aria-hidden>
    <rect x="9.5" y="3" width="5" height="18" rx="1.2" />
    <rect x="3" y="9.5" width="18" height="5" rx="1.2" />
  </svg>
)

export function LogoMark({ className = 'h-10 w-10 rounded-xl' }: { className?: string }) {
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center bg-accent text-paper ${className}`}>
      {CROSS}
    </span>
  )
}
