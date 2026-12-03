// Which links stay in the window: the pages of the difit server the app shows, and nothing else.

// The server is reachable as 127.0.0.1 and as localhost, on the port of the origin it runs on.
export function allowedOrigins(origin) {
  const { port } = new URL(origin);
  return [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
}

// 'internal': open in the window. 'external': a web page, for the default browser.
// 'blocked': any other scheme (javascript:, data:, file:, ...) or something that is no URL.
export function linkTarget(url, origins) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return 'blocked';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'blocked';
  }
  return origins.includes(parsed.origin) ? 'internal' : 'external';
}
