import {jest} from '@jest/globals';

export const fetchMock = jest.fn<typeof fetch>();
globalThis.fetch = fetchMock;

/** Подставляет данные для следующего запроса в тестах компонентов. */
export function respondWith(data: unknown): void {
  fetchMock.mockResolvedValueOnce({ok: true, json: async () => data} as Response);
}
