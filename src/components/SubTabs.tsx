export function SubTabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <nav className="mt-2 flex gap-2" aria-label="Sections">
      {options.map(([v, text]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          aria-current={value === v ? 'page' : undefined}
          className={`min-h-14 flex-1 border-b-4 px-2 text-lg font-bold ${value === v ? 'border-accent text-accent-2' : 'border-transparent text-ink-2'}`}
        >
          {text}
        </button>
      ))}
    </nav>
  )
}
