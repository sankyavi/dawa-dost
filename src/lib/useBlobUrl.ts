import { useEffect, useState } from 'react'
import { isUrl, resolveRef } from './blobs'

export function useBlobUrl(ref: string | undefined): string | undefined {
  const [url, setUrl] = useState<string | undefined>(ref && isUrl(ref) ? ref : undefined)
  useEffect(() => {
    let alive = true
    resolveRef(ref).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [ref])
  return url
}
