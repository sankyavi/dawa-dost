import { useEffect, useState } from 'react'
import { demoNow, useApp } from '../store/store'

/** Re-renders every `ms` with the current demo-clock time. */
export function useNow(ms = 5000): number {
  const offset = useApp((s) => s.demo.offsetMs)
  const [now, setNow] = useState(() => demoNow())
  useEffect(() => {
    setNow(demoNow())
    const t = setInterval(() => setNow(demoNow()), ms)
    return () => clearInterval(t)
  }, [ms, offset])
  return now
}
