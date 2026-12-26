import {jest} from '@jest/globals';

export const fetchMock = jest.fn<typeof fetch>();
globalThis.fetch = fetchMock;

export function respondWith(data: unknown) {
  fetchMock.mockResolvedValueOnce({ok: true, text: async () => JSON.stringify(data)} as Response);
}
