export type Transfer = { bytes: number, ms: number }
export async function get<T>(path: string, signal?: AbortSignal, measured?: (info: Transfer) => void): Promise<T> {
  const start = performance.now()
  const response = await fetch('/api/' + path, { signal, cache: 'no-store' })
  const body = await response.text()
  const value = JSON.parse(body)
  if (!response.ok) throw new Error(value.message)
  if (measured && !signal?.aborted) measured({ bytes:new TextEncoder().encode(body).byteLength, ms:performance.now()-start })
  return value
}
