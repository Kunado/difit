// The life of the window. Closing it hides it, so the app stays in the Dock; only quitting closes it.
export function closeAction({ quitting }) {
  return quitting ? 'close' : 'hide';
}

// One health check of the server shown. A failure asks for a restart once `limit` of them
// came in a row.
export function healthStep({ failures }, ok, limit = 2) {
  if (ok) {
    return { failures: 0, restart: false };
  }
  const next = failures + 1;
  return { failures: next, restart: next >= limit };
}
