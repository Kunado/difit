import { afterEach, describe, expect, it, vi } from 'vitest';

import { putReview } from './reviewApi';

afterEach(() => {
  vi.unstubAllGlobals();
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('putReview', () => {
  it('PUTs the wanted state as JSON and returns the review the server saved', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        success: true,
        id: 'aaaaaaaaaaaaaaaa',
        review: { state: 'done', doneAt: '2026-12-03T00:00:00.000Z' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const endpoint = new URL('/api/sessions/aaaaaaaaaaaaaaaa/review', 'http://localhost:4966');

    const review = await putReview(endpoint, 'done');

    expect(review).toEqual({ state: 'done', doneAt: '2026-12-03T00:00:00.000Z' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url).toBe(endpoint);
    expect(init.method).toBe('PUT');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual({ state: 'done' });
  });

  it('throws when the answer carries no review, because the saved state is then unknown', async () => {
    for (const body of [{ success: true }, { success: true, review: 'done' }, null]) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => jsonResponse(body)),
      );
      await expect(putReview('/api/sessions/aaaaaaaaaaaaaaaa/review', 'none')).rejects.toThrow();
    }
  });

  it('throws when the server refuses, so the caller can say it failed', async () => {
    for (const status of [400, 403, 404, 415, 500]) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => jsonResponse({ error: 'no' }, status)),
      );
      await expect(putReview('/api/sessions/aaaaaaaaaaaaaaaa/review', 'done')).rejects.toThrow(
        String(status),
      );
    }
  });

  it('throws when the request cannot be made', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    await expect(putReview('/api/sessions/aaaaaaaaaaaaaaaa/review', 'done')).rejects.toThrow();
  });
});
