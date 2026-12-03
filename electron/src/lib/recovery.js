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
