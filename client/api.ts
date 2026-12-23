export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/' + path, { signal, cache: 'no-store' })
  const value = await response.json()
  if (!response.ok) throw new Error(value.message)
  return value
}
