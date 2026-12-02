import type { ReactNode } from 'react';

import { currentSessionId } from '../utils/sessionApi';

import { SessionNavBar } from './SessionNavBar';

/**
 * Puts the bar above the app on the page of a session of the multi-session server (/s/<id>/).
 * Anywhere else (the list, a single-mode page) the app is shown as it is.
 *
 * App takes the whole screen (h-screen) in each of its states. Here the bar keeps its height
 * and the app takes the rest: `[&>.h-screen]` overrides that h-screen with h-full, so that
 * the app scrolls inside, and its sticky header stays. The frame uses no transform, filter,
 * or perspective, which would turn it into the containing block of the fixed elements inside.
 */
export function SessionFrame({ children }: { children: ReactNode }) {
  const sessionId = currentSessionId();
  if (sessionId === undefined) {
    return <>{children}</>;
  }
  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <SessionNavBar sessionId={sessionId} />
      <div className="flex min-h-0 flex-1 flex-col [&>.h-screen]:h-full [&>.h-screen]:min-h-0">
        {children}
      </div>
    </div>
  );
}
