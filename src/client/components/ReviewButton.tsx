import { useState } from 'react';

import type { ReviewInfo } from '../utils/sessionInfo';

const TEXT = {
  none: 'Mark reviewed',
  done: 'Reviewed',
  acknowledged: 'Picked up by Bot',
} as const;

const HINT = {
  none: 'Mark this pull request as reviewed',
  done: 'Reviewed. Click to mark it as not reviewed',
  acknowledged: 'A bot has picked up the review. Click to mark it as not reviewed',
} as const;

interface ReviewButtonProps {
  review: ReviewInfo;
  /** The PR label, put after the text in the accessible name so a list of buttons tells apart. */
  label?: string;
  /**
   * Saves the wanted state. It reports a failure itself: the button only waits for it, and
   * works again afterwards.
   */
  onChange: (next: 'done' | 'none') => Promise<void>;
}

/**
 * The mark that a PR was reviewed, for the list and for the bar of a review page. A click
 * sets it, or clears it from done and from picked up by a bot.
 */
export function ReviewButton({ review, label, onChange }: ReviewButtonProps) {
  const [pending, setPending] = useState(false);
  const text = TEXT[review.state];
  const marked = review.state !== 'none';

  const click = async () => {
    if (pending) {
      return;
    }
    setPending(true);
    try {
      await onChange(marked ? 'none' : 'done');
    } catch {
      // onChange reports its own failure; the button only has to work again.
    } finally {
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void click()}
      disabled={pending}
      aria-busy={pending}
      aria-pressed={marked}
      aria-label={label === undefined ? undefined : `${text} ${label}`}
      title={HINT[review.state]}
      className={`shrink-0 whitespace-nowrap rounded border px-3 py-1 text-sm transition-colors disabled:cursor-wait disabled:opacity-60 ${
        marked
          ? 'border-github-accent text-github-text-primary hover:border-github-text-secondary'
          : 'border-github-border text-github-text-secondary hover:border-github-accent hover:text-github-text-primary'
      }`}
    >
      {text}
    </button>
  );
}
