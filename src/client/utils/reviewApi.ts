import { parseReview, type ReviewInfo } from './sessionInfo';

/**
 * Sets (done) or clears (none) the review mark of a session: PUT /api/sessions/:id/review.
 * Returns the mark the server saved, and throws when it did not.
 *
 * On a /s/<id>/ page, a string URL beginning /api/ goes to /s/<id>/api/ instead (see
 * installSessionApiRouting), so a caller there passes a URL object built on the page origin.
 */
export async function putReview(
  endpoint: string | URL,
  state: 'done' | 'none',
): Promise<ReviewInfo> {
  // The server takes session writes only as JSON, which a cross-site form cannot send.
  const response = await fetch(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  });
  if (!response.ok) {
    throw new Error(`PUT answered ${response.status}`);
  }
  const body: unknown = await response.json();
  const review: unknown =
    typeof body === 'object' && body !== null ? Reflect.get(body, 'review') : undefined;
  if (typeof review !== 'object' || review === null) {
    throw new Error('PUT answered without the saved review');
  }
  return parseReview(review);
}
