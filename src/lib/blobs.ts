import { get, set, del } from 'idb-keyval'

const urlCache = new Map<string, string>()

export function isUrl(ref: string): boolean {
  return ref.startsWith('/') || ref.startsWith('http') || ref.startsWith('data:') || ref.startsWith('blob:')
}

export async function putBlob(blob: Blob, prefix = 'blob'): Promise<string> {
  const key = `${prefix}:${crypto.randomUUID()}`
  await set(key, blob)
  return key
}

export async function getBlob(key: string): Promise<Blob | undefined> {
  return get<Blob>(key)
}

export async function resolveRef(ref: string | undefined): Promise<string | undefined> {
  if (!ref) return undefined
  if (isUrl(ref)) return ref
  const cached = urlCache.get(ref)
  if (cached) return cached
  const blob = await get<Blob>(ref)
  if (!blob) return undefined
  const url = URL.createObjectURL(blob)
  urlCache.set(ref, url)
  return url
}

export async function deleteBlob(key: string): Promise<void> {
  urlCache.delete(key)
  await del(key)
}
