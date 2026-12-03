// Coming back after the server stopped, maybe on another port: to the page that was open.
export function recoveredUrl(lastUrl, newOrigin) {
  try {
    const { protocol, pathname, search, hash } = new URL(lastUrl);
    if (protocol === 'http:' || protocol === 'https:') {
      return `${newOrigin}${pathname}${search}${hash}`;
    }
  } catch {
    // No page to go back to: the list.
  }
  return `${newOrigin}/`;
}

const SESSION_PAGE = /^\/s\/([0-9a-f]{16})(?:\/|$)/;

// A restarted server restores the PRs it had in the background, after it answers: a session page
// of a PR that is not open again answers 404. 'none': the page is no session page.
// 'restoring': ask again. 'open': go back to it. 'gone': it will not come back, show the list.
// sessions: the `sessions` of GET /api/sessions; anything else is a read that did not work.
export function sessionPageState(lastUrl, sessions) {
  let pathname;
  try {
    ({ pathname } = new URL(lastUrl));
  } catch {
    return 'none';
  }
  const id = SESSION_PAGE.exec(pathname)?.[1];
  if (id === undefined) {
    return 'none';
  }
  if (!Array.isArray(sessions)) {
    return 'restoring';
  }
  const session = sessions.find((one) => typeof one === 'object' && one !== null && one.id === id);
  if (session?.status === 'open') {
    return 'open';
  }
  return session?.status === 'restoring' ? 'restoring' : 'gone';
}
