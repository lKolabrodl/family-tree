export type Transfer = {bytes: number; ms: number};
export async function get<T>(path: string, signal: AbortSignal, measured?: (info: Transfer) => void): Promise<T> {
  const start = performance.now();
  const response = await fetch(path, {signal});
  if (!response.ok) throw new Error('Не удалось загрузить данные. Обнови страницу.');
  const body = await response.text();
  const value = JSON.parse(body);
  if (measured && !signal.aborted) measured({bytes: new TextEncoder().encode(body).byteLength, ms: performance.now() - start});
  return value;
}
