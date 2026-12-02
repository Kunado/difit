import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SessionList } from './SessionList';

// The review mark as GET /api/sessions reports it.
interface FakeReview {
  state: unknown;
  doneAt?: string;
  acknowledgedAt?: string;
}

interface FakeSession {
  id: string;
  url: string;
  prUrl: string;
  label: string;
  title?: string;
  createdAt: string;
  review?: FakeReview;
}

const ALPHA: FakeSession = {
  id: 'aaaaaaaaaaaaaaaa',
  url: '/s/aaaaaaaaaaaaaaaa/',
  prUrl: 'https://github.com/octo/alpha/pull/1',
  label: 'octo/alpha#1',
  title: 'Add the alpha feature',
  createdAt: '2026-11-24T01:02:03.000Z',
};

const BETA: FakeSession = {
  id: 'bbbbbbbbbbbbbbbb',
  url: '/s/bbbbbbbbbbbbbbbb/',
  prUrl: 'https://github.com/octo/beta/pull/2',
  label: 'octo/beta#2',
  title: 'Fix the beta bug',
  createdAt: '2026-11-24T04:05:06.000Z',
};

interface RecordedRequest {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// A saved PR the server is still reopening or could not reopen: it has no page yet.
interface PendingSession {
  id: string;
  status: 'restoring' | 'failed';
  prUrl: string;
  label: string;
  error?: string;
  review?: FakeReview;
}

const RESTORING: PendingSession = {
  id: 'cccccccccccccccc',
  status: 'restoring',
  prUrl: 'https://github.com/octo/gamma/pull/3',
  label: 'octo/gamma#3',
};

const FAILED: PendingSession = {
  id: 'dddddddddddddddd',
  status: 'failed',
  prUrl: 'https://github.com/octo/delta/pull/4',
  label: 'octo/delta#4',
  error: 'Could not fetch the pull request with gh.',
};

// Answers like the multi-session server: GET /api/sessions lists `open`,
// GET /api/server-info reports `prList.warning`, DELETE /api/sessions/:id removes the
// session from the list, and PUT /api/sessions/:id/review sets or clears its review mark.
// `reviewGate` holds the PUT answers back until it settles.
function fakeServer(initial: Array<FakeSession | PendingSession>) {
  const open = initial.map((session) => ({ ...session }));
  const requests: RecordedRequest[] = [];
  const state: {
    failDeletes: boolean;
    failReviews: boolean;
    reviewGate: Promise<void> | undefined;
    warning: string | undefined;
    serverInfoStatus: number;
  } = {
    failDeletes: false,
    failReviews: false,
    reviewGate: undefined,
    warning: undefined,
    serverInfoStatus: 200,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      requests.push({ url, method, headers: new Headers(init?.headers), body: init?.body });
      if (method === 'GET' && url === '/api/sessions') {
        return jsonResponse({ sessions: open });
      }
      if (method === 'GET' && url === '/api/server-info') {
        return jsonResponse(
          {
            app: 'difit',
            mode: 'multi',
            prList: { path: '/home/me/.difit/prs.json', warning: state.warning },
          },
          state.serverInfoStatus,
        );
      }
      const reviewId = /^\/api\/sessions\/([^/]+)\/review$/.exec(url)?.[1];
      if (method === 'PUT' && reviewId !== undefined) {
        await state.reviewGate;
        if (state.failReviews) {
          return jsonResponse({ error: 'Internal server error' }, 500);
        }
        const row = open.find((session) => session.id === reviewId);
        if (!row) {
          return jsonResponse({ error: 'Unknown session' }, 404);
        }
        const wanted: unknown = JSON.parse(String(init?.body));
        const review: FakeReview =
          typeof wanted === 'object' && wanted !== null && Reflect.get(wanted, 'state') === 'done'
            ? { state: 'done', doneAt: '2026-12-03T00:00:00.000Z' }
            : { state: 'none' };
        row.review = review;
        return jsonResponse({ success: true, id: reviewId, review });
      }
      const id = /^\/api\/sessions\/([^/]+)$/.exec(url)?.[1];
      if (method === 'DELETE' && id !== undefined) {
        if (state.failDeletes) {
          return jsonResponse({ error: 'Internal server error' }, 500);
        }
        const index = open.findIndex((session) => session.id === id);
        if (index === -1) {
          return jsonResponse({ error: 'Unknown session' }, 404);
        }
        open.splice(index, 1);
        return jsonResponse({ success: true, id });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    }),
  );
  const listRequests = () =>
    requests.filter((request) => request.method === 'GET' && request.url === '/api/sessions');
  return { open, requests, listRequests, state };
}

// The links to a review page (/s/<id>/), as opposed to the one to the PR on GitHub.
const reviewPageLinks = () =>
  screen
    .queryAllByRole('link')
    .map((link) => link.getAttribute('href'))
    .filter((href) => href?.startsWith('/s/'));

const rowOf = (label: string) => {
  const row = screen.getByText(label).closest('li');
  if (!row) {
    throw new Error(`no row for ${label}`);
  }
  return row;
};

let visibility: DocumentVisibilityState = 'visible';

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('SessionList', () => {
  it('lists each open PR with its label, title, and the time it was added', async () => {
    fakeServer([ALPHA, BETA]);

    render(<SessionList />);

    for (const session of [ALPHA, BETA]) {
      expect(await screen.findByText(session.label)).toBeInTheDocument();
      expect(screen.getByText(session.title ?? '')).toBeInTheDocument();
      const time = document.querySelector(`time[datetime="${session.createdAt}"]`);
      expect(time).not.toBeNull();
      expect(time).toHaveTextContent(/\S/);
    }
  });

  it('keeps listing the open PRs while saved ones are being restored or failed', async () => {
    fakeServer([ALPHA, RESTORING, FAILED]);

    render(<SessionList />);

    expect(await screen.findByRole('link', { name: /octo\/alpha#1/ })).toBeInTheDocument();
    expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument();
  });

  it('shows a PR being restored as restoring, without a review page link or a Close button', async () => {
    fakeServer([ALPHA, RESTORING]);

    render(<SessionList />);

    expect(await screen.findByText(RESTORING.label)).toBeInTheDocument();
    expect(screen.getByText(/Restoring/)).toBeInTheDocument();
    expect(reviewPageLinks()).toEqual([ALPHA.url]);
    // The server answers 409 to a DELETE while the PR is being created, and the list
    // cannot tell a PR waiting to be restored from one being restored.
    expect(screen.queryByRole('button', { name: 'Close octo/gamma#3' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close octo/alpha#1' })).toBeInTheDocument();
  });

  it('shows a PR that failed to restore as failed with the server error, without a review page link', async () => {
    fakeServer([FAILED]);

    render(<SessionList />);

    expect(await screen.findByText(FAILED.label)).toBeInTheDocument();
    expect(screen.getByText(/Failed/)).toBeInTheDocument();
    expect(screen.getByText(FAILED.error ?? '')).toBeInTheDocument();
    expect(reviewPageLinks()).toEqual([]);
    expect(screen.queryByText(/Restoring/)).not.toBeInTheDocument();
  });

  it('closes a failed PR with a DELETE, then drops its row', async () => {
    const server = fakeServer([ALPHA, FAILED]);
    const user = userEvent.setup();
    render(<SessionList />);

    await user.click(await screen.findByRole('button', { name: 'Close octo/delta#4' }));

    await waitFor(() => expect(screen.queryByText(FAILED.label)).not.toBeInTheDocument());
    const deletes = server.requests.filter((request) => request.method === 'DELETE');
    expect(deletes.map((request) => request.url)).toEqual(['/api/sessions/dddddddddddddddd']);
    expect(deletes[0]?.headers.get('Content-Type')).toBe('application/json');
    expect(screen.getByText(ALPHA.label)).toBeInTheDocument();
  });

  it('turns a restoring row into a link once the server has opened the PR', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const server = fakeServer([RESTORING]);
    render(<SessionList />);
    expect(await screen.findByText(/Restoring/)).toBeInTheDocument();

    server.open.splice(0, 1, {
      id: RESTORING.id,
      url: '/s/cccccccccccccccc/',
      prUrl: RESTORING.prUrl,
      label: RESTORING.label,
      title: 'Gamma is open',
      createdAt: '2026-11-24T07:08:09.000Z',
    });
    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(await screen.findByRole('link', { name: /octo\/gamma#3/ })).toHaveAttribute(
      'href',
      '/s/cccccccccccccccc/',
    );
    expect(screen.queryByText(/Restoring/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close octo/gamma#3' })).toBeInTheDocument();
  });

  it('links each PR to its review page', async () => {
    fakeServer([ALPHA, BETA]);

    render(<SessionList />);

    expect(await screen.findByRole('link', { name: /octo\/alpha#1/ })).toHaveAttribute(
      'href',
      '/s/aaaaaaaaaaaaaaaa/',
    );
    expect(screen.getByRole('link', { name: /octo\/beta#2/ })).toHaveAttribute(
      'href',
      '/s/bbbbbbbbbbbbbbbb/',
    );
  });

  describe('the link to the PR on GitHub', () => {
    const githubLinkOf = (label: string) =>
      within(rowOf(label)).getByRole('link', { name: 'GitHub' });

    it('is on every row, open, restoring, or failed, and opens GitHub in a new tab', async () => {
      fakeServer([ALPHA, RESTORING, FAILED]);

      render(<SessionList />);

      await screen.findByText(ALPHA.label);
      for (const session of [ALPHA, RESTORING, FAILED]) {
        const link = githubLinkOf(session.label);
        expect(link).toHaveAttribute('href', session.prUrl);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      }
    });

    it('sits beside the review page link, not inside it, so a click cannot open the review page', async () => {
      fakeServer([ALPHA]);

      render(<SessionList />);

      const reviewLink = await screen.findByRole('link', { name: /octo\/alpha#1/ });
      const githubLink = githubLinkOf(ALPHA.label);
      expect(reviewLink).not.toContainElement(githubLink);
      expect(githubLink.closest('a[href^="/s/"]')).toBeNull();
      expect(githubLink.parentElement).toBe(reviewLink.parentElement);
      // The accessible names stay apart, so a name match on the PR label finds one link.
      expect(screen.getAllByRole('link', { name: /octo\/alpha#1/ })).toEqual([reviewLink]);
      expect(githubLink).not.toHaveAccessibleName(/octo\/alpha#1/);
    });

    it('keeps the GitHub link when a restoring row becomes open', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      const server = fakeServer([RESTORING]);
      render(<SessionList />);
      await screen.findByText(/Restoring/);
      expect(githubLinkOf(RESTORING.label)).toHaveAttribute('href', RESTORING.prUrl);

      server.open.splice(0, 1, {
        id: RESTORING.id,
        url: '/s/cccccccccccccccc/',
        prUrl: RESTORING.prUrl,
        label: RESTORING.label,
        title: 'Gamma is open',
        createdAt: '2026-11-24T07:08:09.000Z',
      });
      await act(() => vi.advanceTimersByTimeAsync(5000));

      await screen.findByRole('link', { name: /octo\/gamma#3/ });
      expect(githubLinkOf(RESTORING.label)).toHaveAttribute('href', RESTORING.prUrl);
    });

    it('is left out for a row without a prUrl or with one that is not http or https', async () => {
      fakeServer([
        {
          ...ALPHA,
          id: '1111111111111111',
          label: 'octo/none#1',
          prUrl: undefined,
        } as unknown as FakeSession,
        { ...ALPHA, id: '2222222222222222', label: 'octo/js#2', prUrl: 'javascript:alert(1)' },
        { ...ALPHA, id: '3333333333333333', label: 'octo/ftp#3', prUrl: 'ftp://example.com/x' },
        { ...ALPHA, id: '4444444444444444', label: 'octo/num#4', prUrl: 42 as unknown as string },
        {
          ...ALPHA,
          id: '5555555555555555',
          label: 'octo/ok#5',
          prUrl: 'http://ghe.example/o/r/pull/5',
        },
      ]);

      render(<SessionList />);

      await screen.findByText('octo/ok#5');
      for (const label of ['octo/none#1', 'octo/js#2', 'octo/ftp#3', 'octo/num#4']) {
        expect(within(rowOf(label)).queryByRole('link', { name: 'GitHub' })).toBeNull();
        // The row itself still lists, with its review page link.
        expect(within(rowOf(label)).getByRole('link', { name: new RegExp(label) })).toBeDefined();
      }
      expect(githubLinkOf('octo/ok#5')).toHaveAttribute('href', 'http://ghe.example/o/r/pull/5');
    });

    it('does not stop the Close button from closing the row', async () => {
      fakeServer([ALPHA, FAILED]);
      const user = userEvent.setup();
      render(<SessionList />);
      await screen.findByText(FAILED.label);

      await user.click(screen.getByRole('button', { name: 'Close octo/delta#4' }));

      await waitFor(() => expect(screen.queryByText(FAILED.label)).not.toBeInTheDocument());
      expect(githubLinkOf(ALPHA.label)).toBeInTheDocument();
    });
  });

  it('closes a PR with a DELETE the server accepts from a browser page, then drops its row', async () => {
    const server = fakeServer([ALPHA, BETA]);
    const user = userEvent.setup();
    render(<SessionList />);

    await user.click(await screen.findByRole('button', { name: 'Close octo/alpha#1' }));

    await waitFor(() => expect(screen.queryByText(ALPHA.label)).not.toBeInTheDocument());
    expect(screen.getByText(BETA.label)).toBeInTheDocument();
    const deletes = server.requests.filter((request) => request.method === 'DELETE');
    expect(deletes).toHaveLength(1);
    // A relative URL keeps the request same-origin, so the browser sends this page's
    // Origin, which guardRequest accepts. The server takes session writes only as JSON.
    expect(deletes[0]?.url).toBe('/api/sessions/aaaaaaaaaaaaaaaa');
    expect(deletes[0]?.headers.get('Content-Type')).toBe('application/json');
    expect(deletes[0]?.body).toBeUndefined();
    expect(server.open).toEqual([BETA]);
  });

  it('keeps the row and says so when the server fails to close the PR', async () => {
    const server = fakeServer([ALPHA]);
    server.state.failDeletes = true;
    const user = userEvent.setup();
    render(<SessionList />);

    await user.click(await screen.findByRole('button', { name: 'Close octo/alpha#1' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/octo\/alpha#1/);
    expect(screen.getByText(ALPHA.label)).toBeInTheDocument();
  });

  it('drops the row when the PR was already closed elsewhere', async () => {
    const server = fakeServer([ALPHA]);
    const user = userEvent.setup();
    render(<SessionList />);
    const close = await screen.findByRole('button', { name: 'Close octo/alpha#1' });
    server.open.splice(0);

    await user.click(close);

    await waitFor(() => expect(screen.queryByText(ALPHA.label)).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says there are no open PRs and how to add one', async () => {
    fakeServer([]);

    render(<SessionList />);

    expect(await screen.findByText(/no open pull requests/i)).toBeInTheDocument();
    expect(screen.getByText(/POST \/api\/sessions/)).toBeInTheDocument();
  });

  it('picks up PRs added and closed elsewhere by polling', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const server = fakeServer([ALPHA]);
    render(<SessionList />);
    expect(await screen.findByText(ALPHA.label)).toBeInTheDocument();

    server.open.splice(0, 1, BETA);
    await act(() => vi.advanceTimersByTimeAsync(5000));

    expect(await screen.findByText(BETA.label)).toBeInTheDocument();
    expect(screen.queryByText(ALPHA.label)).not.toBeInTheDocument();
  });

  it('stops polling while the tab is hidden and refreshes when it is shown again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const server = fakeServer([ALPHA]);
    render(<SessionList />);
    expect(await screen.findByText(ALPHA.label)).toBeInTheDocument();

    act(() => setVisibility('hidden'));
    const requestsWhenHidden = server.listRequests().length;
    server.open.push(BETA);
    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(server.listRequests()).toHaveLength(requestsWhenHidden);
    expect(screen.queryByText(BETA.label)).not.toBeInTheDocument();

    act(() => setVisibility('visible'));

    expect(await screen.findByText(BETA.label)).toBeInTheDocument();
  });

  it('warns at the top when the server cannot read or save the PR list', async () => {
    const server = fakeServer([ALPHA]);
    server.state.warning =
      'prs.json is not valid JSON. The PR list is not saved until the file is fixed or removed and difit restarts.';

    render(<SessionList />);

    const warning = await screen.findByText(/prs\.json is not valid JSON/);
    expect(warning).toBeInTheDocument();
    expect(screen.getByText(ALPHA.label)).toBeInTheDocument();
    expect(
      warning.compareDocumentPosition(screen.getByText(ALPHA.label)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(server.requests.some((request) => request.url === '/api/server-info')).toBe(true);
  });

  it('shows no warning when the PR list is fine', async () => {
    fakeServer([ALPHA]);

    render(<SessionList />);

    expect(await screen.findByText(ALPHA.label)).toBeInTheDocument();
    expect(screen.queryByText(/not saved/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('still lists the PRs when the server info cannot be read', async () => {
    const server = fakeServer([ALPHA]);
    server.state.serverInfoStatus = 500;

    render(<SessionList />);

    expect(await screen.findByText(ALPHA.label)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('picks up a warning that appears later, and drops it once it is gone', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const server = fakeServer([ALPHA]);
    render(<SessionList />);
    expect(await screen.findByText(ALPHA.label)).toBeInTheDocument();
    expect(screen.queryByText(/Could not save/)).not.toBeInTheDocument();

    server.state.warning = 'Could not save the PR list: disk full';
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(await screen.findByText(/Could not save the PR list/)).toBeInTheDocument();

    server.state.warning = undefined;
    await act(() => vi.advanceTimersByTimeAsync(5000));
    await waitFor(() => expect(screen.queryByText(/Could not save/)).not.toBeInTheDocument());
  });

  describe('the review button', () => {
    const reviewButtonOf = (label: string) =>
      within(rowOf(label)).getByRole('button', {
        name: new RegExp(`^(Mark reviewed|Reviewed|Picked up by Bot) ${label}$`),
      });

    const putsOf = (server: ReturnType<typeof fakeServer>) =>
      server.requests.filter((request) => request.method === 'PUT');

    const DONE: FakeReview = { state: 'done', doneAt: '2026-12-02T10:00:00.000Z' };
    const ACKNOWLEDGED: FakeReview = {
      state: 'acknowledged',
      doneAt: '2026-12-02T10:00:00.000Z',
      acknowledgedAt: '2026-12-02T10:05:00.000Z',
    };

    it('offers to mark a PR with no review mark as reviewed, and marks it with a PUT', async () => {
      const server = fakeServer([ALPHA, BETA]);
      const user = userEvent.setup();
      render(<SessionList />);
      await screen.findByText(ALPHA.label);

      expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Mark reviewed');
      await user.click(reviewButtonOf(ALPHA.label));

      await waitFor(() => expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Reviewed'));
      const puts = putsOf(server);
      expect(puts.map((request) => request.url)).toEqual(['/api/sessions/aaaaaaaaaaaaaaaa/review']);
      expect(JSON.parse(String(puts[0]?.body))).toEqual({ state: 'done' });
      // The server only takes session writes as JSON, which a cross-site form cannot send.
      expect(puts[0]?.headers.get('Content-Type')).toBe('application/json');
      // Another row is left alone.
      expect(reviewButtonOf(BETA.label)).toHaveTextContent('Mark reviewed');
    });

    it('shows a reviewed PR as Reviewed, and clears the mark with {"state":"none"}', async () => {
      const server = fakeServer([{ ...ALPHA, review: DONE }]);
      const user = userEvent.setup();
      render(<SessionList />);
      await screen.findByText(ALPHA.label);

      expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Reviewed');
      await user.click(reviewButtonOf(ALPHA.label));

      await waitFor(() => expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Mark reviewed'));
      expect(JSON.parse(String(putsOf(server)[0]?.body))).toEqual({ state: 'none' });
    });

    it('shows a PR a bot has picked up, and lets the user take it back to not reviewed', async () => {
      const server = fakeServer([{ ...ALPHA, review: ACKNOWLEDGED }]);
      const user = userEvent.setup();
      render(<SessionList />);
      await screen.findByText(ALPHA.label);

      expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Picked up by Bot');
      await user.click(reviewButtonOf(ALPHA.label));

      await waitFor(() => expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Mark reviewed'));
      expect(JSON.parse(String(putsOf(server)[0]?.body))).toEqual({ state: 'none' });
    });

    it('treats a missing or unknown review as not reviewed', async () => {
      fakeServer([
        ALPHA,
        { ...BETA, review: { state: 'in-progress' } },
        { ...ALPHA, id: 'eeeeeeeeeeeeeeee', label: 'octo/eps#5', review: { state: 7 } },
      ]);

      render(<SessionList />);

      await screen.findByText(ALPHA.label);
      for (const label of [ALPHA.label, BETA.label, 'octo/eps#5']) {
        expect(reviewButtonOf(label)).toHaveTextContent('Mark reviewed');
      }
    });

    it('is only on open rows, not on restoring or failed ones', async () => {
      fakeServer([ALPHA, RESTORING, FAILED]);

      render(<SessionList />);

      await screen.findByText(ALPHA.label);
      expect(reviewButtonOf(ALPHA.label)).toBeInTheDocument();
      for (const label of [RESTORING.label, FAILED.label]) {
        expect(
          within(rowOf(label)).queryByRole('button', { name: /reviewed|Picked up/i }),
        ).not.toBeInTheDocument();
      }
    });

    it('sits beside the review page link, not inside it, and keeps the link names apart', async () => {
      fakeServer([ALPHA]);

      render(<SessionList />);

      const reviewLink = await screen.findByRole('link', { name: /octo\/alpha#1/ });
      const button = reviewButtonOf(ALPHA.label);
      expect(reviewLink).not.toContainElement(button);
      expect(button.closest('a')).toBeNull();
      expect(button.parentElement).toBe(reviewLink.parentElement);
      expect(button.parentElement?.tagName).toBe('LI');
      expect(screen.getAllByRole('link', { name: /octo\/alpha#1/ })).toEqual([reviewLink]);
    });

    it('sends one PUT while one is in flight, and disables the button meanwhile', async () => {
      const server = fakeServer([ALPHA]);
      let release: () => void = () => {};
      server.state.reviewGate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const user = userEvent.setup();
      render(<SessionList />);
      await screen.findByText(ALPHA.label);

      await user.click(reviewButtonOf(ALPHA.label));
      await user.click(reviewButtonOf(ALPHA.label));

      expect(reviewButtonOf(ALPHA.label)).toBeDisabled();
      expect(putsOf(server)).toHaveLength(1);

      release();
      await waitFor(() => expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Reviewed'));
      expect(reviewButtonOf(ALPHA.label)).toBeEnabled();
      expect(putsOf(server)).toHaveLength(1);
    });

    it('keeps the state and says so when the server fails to save the mark', async () => {
      const server = fakeServer([ALPHA]);
      server.state.failReviews = true;
      const user = userEvent.setup();
      render(<SessionList />);
      await screen.findByText(ALPHA.label);

      await user.click(reviewButtonOf(ALPHA.label));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not update the review mark of octo/alpha#1.',
      );
      expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Mark reviewed');
      expect(reviewButtonOf(ALPHA.label)).toBeEnabled();

      // A retry that works clears the message.
      server.state.failReviews = false;
      await user.click(reviewButtonOf(ALPHA.label));
      await waitFor(() => expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Reviewed'));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('picks up a bot taking the mark by polling', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      const server = fakeServer([{ ...ALPHA, review: DONE }]);
      render(<SessionList />);
      await screen.findByText(ALPHA.label);
      expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Reviewed');

      const row = server.open[0];
      if (row) {
        row.review = ACKNOWLEDGED;
      }
      await act(() => vi.advanceTimersByTimeAsync(5000));

      await waitFor(() =>
        expect(reviewButtonOf(ALPHA.label)).toHaveTextContent('Picked up by Bot'),
      );
    });
  });

  describe('on a narrow screen', () => {
    it('lets the row wrap and the long texts shrink, instead of squeezing the right side', async () => {
      fakeServer([{ ...ALPHA, title: 'A very long title '.repeat(10) }]);

      render(<SessionList />);

      await screen.findByText(ALPHA.label);
      const row = rowOf(ALPHA.label);
      expect(row).toHaveClass('flex-wrap');
      // The label and the title truncate, within a link that may shrink.
      expect(screen.getByText(ALPHA.label)).toHaveClass('truncate');
      expect(screen.getByText(ALPHA.label).closest('a')).toHaveClass('min-w-0');
      // The buttons and links on the right keep their size and move to the next line instead.
      for (const element of [
        within(row).getByRole('button', { name: /^Mark reviewed/ }),
        within(row).getByRole('link', { name: 'GitHub' }),
        within(row).getByRole('button', { name: /^Close/ }),
      ]) {
        expect(element).toHaveClass('shrink-0');
      }
    });
  });
});
