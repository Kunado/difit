import { useCallback, useState } from 'react';

import { useVisiblePolling } from '../hooks/useVisiblePolling';
import { putReview } from '../utils/reviewApi';
import { parseReview, stringField, webUrl, type ReviewInfo } from '../utils/sessionInfo';

import { ReviewButton } from './ReviewButton';

const POLL_INTERVAL_MS = 3000;

/** What the bar shows of this PR, from its row in GET /api/sessions. */
interface BarSession {
  label: string;
  title: string | undefined;
  prUrl: string | undefined;
  review: ReviewInfo;
}

function findSession(body: unknown, id: string): BarSession | null {
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const sessions: unknown = Reflect.get(body, 'sessions');
  if (!Array.isArray(sessions)) {
    return null;
  }
  for (const item of sessions as unknown[]) {
    if (typeof item === 'object' && item !== null && stringField(item, 'id') === id) {
      return {
        label: stringField(item, 'label') ?? id,
        title: stringField(item, 'title'),
        prUrl: webUrl(stringField(item, 'prUrl')),
        review: parseReview(Reflect.get(item, 'review')),
      };
    }
  }
  return null;
}

// The bar sits outside the review page, where fetch is routed to /s/<id>/api/ for a string
// URL beginning /api/ (installSessionApiRouting). A URL object on the page origin is not.
const serverUrl = (path: string) => new URL(path, window.location.origin);

/**
 * The bar above a review page of the multi-session server: back to the list, the PR on
 * GitHub, and the review mark. The list still works when the PR cannot be found on it.
 */
export function SessionNavBar({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<BarSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A failed read keeps what the bar shows until the next poll.
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(serverUrl('/api/sessions'));
      if (response.ok) {
        setSession(findSession(await response.json(), sessionId));
      }
    } catch {}
  }, [sessionId]);

  useVisiblePolling(refresh, POLL_INTERVAL_MS);

  const changeReview = async (next: 'done' | 'none') => {
    setError(null);
    try {
      const review = await putReview(serverUrl(`/api/sessions/${sessionId}/review`), next);
      setSession((current) => current && { ...current, review });
    } catch {
      setError('Could not update the review mark.');
    }
  };

  return (
    <nav
      aria-label="Pull request"
      className="z-10 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-github-border bg-github-bg-secondary px-4 py-2 text-sm text-github-text-primary"
    >
      <a
        href="/"
        className="shrink-0 text-github-text-secondary hover:text-github-text-primary hover:underline"
      >
        ← PRs
      </a>
      {session && (
        <>
          <div className="min-w-0 flex-1 basis-40 truncate">
            <span className="font-mono text-github-text-secondary">{session.label}</span>
            {session.title && <span className="ml-3 font-medium">{session.title}</span>}
          </div>
          {session.prUrl && (
            <a
              href={session.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded border border-github-border px-3 py-1 text-github-text-secondary transition-colors hover:border-github-text-secondary hover:text-github-text-primary"
            >
              GitHub
            </a>
          )}
          <ReviewButton review={session.review} onChange={changeReview} />
        </>
      )}
      {error && (
        <span role="alert" className="text-github-danger">
          {error}
        </span>
      )}
    </nav>
  );
}
