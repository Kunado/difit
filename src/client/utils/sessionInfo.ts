type ReviewState = 'none' | 'done' | 'acknowledged';

/** The review mark of a saved PR, as the multi-session server reports it. */
export interface ReviewInfo {
  state: ReviewState;
  doneAt?: string;
  acknowledgedAt?: string;
}

export const stringField = (item: object, key: string): string | undefined => {
  const value: unknown = Reflect.get(item, key);
  return typeof value === 'string' ? value : undefined;
};

// The href of a link that opens in a new tab: a javascript: or data: URL must not get there.
export function webUrl(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

// A PR with no review field, or a state this page does not know, has not been reviewed.
export function parseReview(value: unknown): ReviewInfo {
  if (typeof value !== 'object' || value === null) {
    return { state: 'none' };
  }
  const state = stringField(value, 'state');
  if (state !== 'done' && state !== 'acknowledged') {
    return { state: 'none' };
  }
  const doneAt = stringField(value, 'doneAt');
  const acknowledgedAt = stringField(value, 'acknowledgedAt');
  return {
    state,
    ...(doneAt === undefined ? {} : { doneAt }),
    ...(state === 'acknowledged' && acknowledgedAt !== undefined ? { acknowledgedAt } : {}),
  };
}
