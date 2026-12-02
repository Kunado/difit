import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SessionFrame } from './SessionFrame';

const ID = 'aaaaaaaaaaaaaaaa';

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

function stubFetch() {
  const fetchMock = vi.fn(async () =>
    jsonResponse({
      sessions: [
        {
          id: ID,
          url: `/s/${ID}/`,
          prUrl: 'https://github.com/octo/alpha/pull/1',
          label: 'octo/alpha#1',
          createdAt: '2026-11-24T01:02:03.000Z',
        },
      ],
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// Stands in for App: its top element is h-screen, in each of its four states.
const app = <div data-testid="app" className="h-screen flex flex-col" />;

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('SessionFrame', () => {
  it('puts the bar above the app on the page of a session', async () => {
    window.history.replaceState(null, '', `/s/${ID}/`);
    stubFetch();

    render(<SessionFrame>{app}</SessionFrame>);

    const nav = screen.getByRole('navigation');
    expect(nav.nextElementSibling).toContainElement(screen.getByTestId('app'));
    await screen.findByRole('link', { name: 'GitHub' });
  });

  it('adds no bar, and asks for nothing, on the list, on a single-mode page, or anywhere that is no session', () => {
    const fetchMock = stubFetch();
    for (const pathname of ['/', '/s/', '/s/xyz/', '/some/page', '/s/0123456789abcde/']) {
      window.history.replaceState(null, '', pathname);
      const { container, unmount } = render(<SessionFrame>{app}</SessionFrame>);

      expect(screen.queryByRole('navigation'), pathname).not.toBeInTheDocument();
      // The app is rendered as it is, with nothing around it.
      expect(container.firstElementChild, pathname).toBe(screen.getByTestId('app'));
      unmount();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the page inside the screen: the bar keeps its height and the app takes the rest and scrolls inside', async () => {
    window.history.replaceState(null, '', `/s/${ID}/`);
    stubFetch();

    render(<SessionFrame>{app}</SessionFrame>);

    const nav = screen.getByRole('navigation');
    const frame = nav.parentElement;
    const holder = screen.getByTestId('app').parentElement;
    expect(frame).toHaveClass('h-screen', 'flex', 'flex-col', 'overflow-hidden');
    expect(holder?.parentElement).toBe(frame);
    // The bar does not shrink; it sits below the mobile sidebar (z-40), its overlay (z-30),
    // and the modals (z-50).
    expect(nav).toHaveClass('shrink-0', 'z-10');
    // App's own h-screen would make the page taller than the screen by the bar.
    expect(holder).toHaveClass(
      'flex-1',
      'min-h-0',
      'flex',
      'flex-col',
      '[&>.h-screen]:h-full',
      '[&>.h-screen]:min-h-0',
    );
    // transform, filter, and perspective would make a containing block for the fixed
    // elements and the sticky header inside the app.
    for (const element of [frame, nav, holder]) {
      expect(element?.className).not.toMatch(/\b(transform|filter|perspective)\b|backdrop-/);
    }
    await waitFor(() => expect(screen.getByRole('link', { name: 'GitHub' })).toBeInTheDocument());
  });
});
