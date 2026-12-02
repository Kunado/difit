import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installSessionApiRouting } from '../utils/sessionApi';

import { SessionNavBar } from './SessionNavBar';

const ID = 'aaaaaaaaaaaaaaaa';

interface Row {
  id: string;
  url: string;
  prUrl: unknown;
  label: string;
  title?: string;
  createdAt: string;
  review?: { state: string; doneAt?: string; acknowledgedAt?: string };
}

const ALPHA: Row = {
  id: ID,
  url: `/s/${ID}/`,
  prUrl: 'https://github.com/octo/alpha/pull/1',
  label: 'octo/alpha#1',
  title: 'Add the alpha feature',
  createdAt: '2026-11-24T01:02:03.000Z',
};

const BETA: Row = {
  id: 'bbbbbbbbbbbbbbbb',
  url: '/s/bbbbbbbbbbbbbbbb/',
  prUrl: 'https://github.com/octo/beta/pull/2',
  label: 'octo/beta#2',
  title: 'Fix the beta bug',
  createdAt: '2026-11-24T04:05:06.000Z',
  review: { state: 'done', doneAt: '2026-12-02T10:00:00.000Z' },
};

interface Recorded {
  raw: string;
  method: string;
  headers: Headers;
  body: unknown;
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Answers like the multi-session server, on the origin the page came from. A request that
// goes anywhere else, such as /s/<id>/api/sessions, gets a 404 like the real server gives.
function fakeServer(initial: Row[]) {
  const rows = initial.map((row) => ({ ...row }));
  const requests: Recorded[] = [];
  const state: { failReviews: boolean; reviewGate: Promise<void> | undefined } = {
    failReviews: false,
    reviewGate: undefined,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const raw = String(input);
      const method = init?.method ?? 'GET';
      requests.push({ raw, method, headers: new Headers(init?.headers), body: init?.body });
      const path = raw.startsWith(window.location.origin)
        ? raw.slice(window.location.origin.length)
        : raw;
      if (method === 'GET' && path === '/api/sessions') {
        return jsonResponse({ sessions: rows });
      }
      const id = /^\/api\/sessions\/([^/]+)\/review$/.exec(path)?.[1];
      if (method === 'PUT' && id !== undefined) {
        await state.reviewGate;
        if (state.failReviews) {
          return jsonResponse({ error: 'Internal server error' }, 500);
        }
        const row = rows.find((candidate) => candidate.id === id);
        if (!row) {
          return jsonResponse({ error: 'Unknown session' }, 404);
        }
        const wanted: unknown = JSON.parse(String(init?.body));
        row.review =
          typeof wanted === 'object' && wanted !== null && Reflect.get(wanted, 'state') === 'done'
            ? { state: 'done', doneAt: '2026-12-03T00:00:00.000Z' }
            : { state: 'none' };
        return jsonResponse({ success: true, id, review: row.review });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    }),
  );
  return { rows, requests, state };
}

let visibility: DocumentVisibilityState = 'visible';

beforeEach(() => {
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
  window.history.replaceState(null, '', `/s/${ID}/`);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'visibilityState');
  Reflect.deleteProperty(navigator, 'sendBeacon');
  window.history.replaceState(null, '', '/');
});

describe('SessionNavBar', () => {
  it('has the three things the review page needs: back to the list, the PR on GitHub, and the review button', async () => {
    fakeServer([ALPHA, BETA]);

    render(<SessionNavBar sessionId={ID} />);

    const nav = await screen.findByRole('navigation');
    expect(within(nav).getByRole('link', { name: /PRs/ })).toHaveAttribute('href', '/');
    const github = await within(nav).findByRole('link', { name: 'GitHub' });
    expect(github).toHaveAttribute('href', 'https://github.com/octo/alpha/pull/1');
    expect(github).toHaveAttribute('target', '_blank');
    expect(github).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(nav).getByRole('button', { name: 'Mark reviewed' })).toBeInTheDocument();
  });

  it('shows the label and title of this PR, and takes the other PRs of the list for nothing', async () => {
    fakeServer([BETA, ALPHA]);

    render(<SessionNavBar sessionId={ID} />);

    expect(await screen.findByText('octo/alpha#1')).toBeInTheDocument();
    expect(screen.getByText('Add the alpha feature')).toBeInTheDocument();
    expect(screen.queryByText('octo/beta#2')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/octo/alpha/pull/1',
    );
  });

  it("shows this PR's own review state", async () => {
    fakeServer([ALPHA, BETA]);

    render(<SessionNavBar sessionId={BETA.id} />);

    expect(await screen.findByRole('button', { name: 'Reviewed' })).toBeInTheDocument();
  });

  it('asks the server on the origin of the page, not through /s/<id>/, as one fetch with a string would be rewritten', async () => {
    const server = fakeServer([ALPHA]);
    vi.stubGlobal('EventSource', class {});
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      writable: true,
      value: () => true,
    });
    installSessionApiRouting();
    const user = userEvent.setup();
    render(<SessionNavBar sessionId={ID} />);

    await user.click(await screen.findByRole('button', { name: 'Mark reviewed' }));
    await screen.findByRole('button', { name: 'Reviewed' });

    const origin = window.location.origin;
    expect(server.requests.map((request) => [request.method, request.raw])).toEqual([
      ['GET', `${origin}/api/sessions`],
      ['PUT', `${origin}/api/sessions/${ID}/review`],
    ]);
  });

  it('marks the PR with a JSON PUT, shows Reviewed, and clears the mark on the next click', async () => {
    const server = fakeServer([ALPHA]);
    const user = userEvent.setup();
    render(<SessionNavBar sessionId={ID} />);

    await user.click(await screen.findByRole('button', { name: 'Mark reviewed' }));
    await screen.findByRole('button', { name: 'Reviewed' });
    await user.click(screen.getByRole('button', { name: 'Reviewed' }));
    await screen.findByRole('button', { name: 'Mark reviewed' });

    const puts = server.requests.filter((request) => request.method === 'PUT');
    expect(puts.map((request) => JSON.parse(String(request.body)))).toEqual([
      { state: 'done' },
      { state: 'none' },
    ]);
    for (const put of puts) {
      expect(put.headers.get('Content-Type')).toBe('application/json');
    }
  });

  it('takes a PR a bot picked up back to not reviewed', async () => {
    const server = fakeServer([
      { ...ALPHA, review: { state: 'acknowledged', doneAt: 'x', acknowledgedAt: 'y' } },
    ]);
    const user = userEvent.setup();
    render(<SessionNavBar sessionId={ID} />);

    await user.click(await screen.findByRole('button', { name: 'Picked up by Bot' }));

    await screen.findByRole('button', { name: 'Mark reviewed' });
    const put = server.requests.find((request) => request.method === 'PUT');
    expect(JSON.parse(String(put?.body))).toEqual({ state: 'none' });
  });

  it('sends one PUT while one is in flight', async () => {
    const server = fakeServer([ALPHA]);
    let release: () => void = () => {};
    server.state.reviewGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const user = userEvent.setup();
    render(<SessionNavBar sessionId={ID} />);

    await user.click(await screen.findByRole('button', { name: 'Mark reviewed' }));
    await user.click(screen.getByRole('button', { name: 'Mark reviewed' }));

    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toBeDisabled();
    expect(server.requests.filter((request) => request.method === 'PUT')).toHaveLength(1);
    release();
    await screen.findByRole('button', { name: 'Reviewed' });
  });

  it('keeps the state and says so when the server fails to save the mark', async () => {
    const server = fakeServer([ALPHA]);
    server.state.failReviews = true;
    const user = userEvent.setup();
    render(<SessionNavBar sessionId={ID} />);

    await user.click(await screen.findByRole('button', { name: 'Mark reviewed' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not update the review mark.');
    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toBeEnabled();

    server.state.failReviews = false;
    await user.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    await screen.findByRole('button', { name: 'Reviewed' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('leaves out the GitHub link when the prUrl is missing or not http or https', async () => {
    for (const prUrl of [undefined, 'javascript:alert(1)', 'ftp://example.com/x', 42]) {
      fakeServer([{ ...ALPHA, prUrl }]);
      const { unmount } = render(<SessionNavBar sessionId={ID} />);

      await screen.findByRole('button', { name: 'Mark reviewed' });
      expect(screen.queryByRole('link', { name: 'GitHub' }), String(prUrl)).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /PRs/ })).toBeInTheDocument();
      unmount();
    }
  });

  it('still links back to the list when the PR is not on the list, or the list cannot be read', async () => {
    fakeServer([BETA]);
    const { unmount } = render(<SessionNavBar sessionId={ID} />);
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());

    expect(screen.getByRole('link', { name: /PRs/ })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'GitHub' })).not.toBeInTheDocument();
    unmount();

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    render(<SessionNavBar sessionId={ID} />);
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());
    expect(screen.getByRole('link', { name: /PRs/ })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('picks up a bot taking the mark by polling, and stops polling while the tab is hidden', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const server = fakeServer([{ ...ALPHA, review: { state: 'done', doneAt: 'x' } }]);
    render(<SessionNavBar sessionId={ID} />);
    await screen.findByRole('button', { name: 'Reviewed' });

    const row = server.rows[0];
    if (row) {
      row.review = { state: 'acknowledged', doneAt: 'x', acknowledgedAt: 'y' };
    }
    await act(() => vi.advanceTimersByTimeAsync(5000));
    await screen.findByRole('button', { name: 'Picked up by Bot' });

    visibility = 'hidden';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const before = server.requests.length;
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(server.requests).toHaveLength(before);

    visibility = 'visible';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(server.requests.length).toBeGreaterThan(before));
  });
});
