import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ReviewInfo } from '../utils/sessionInfo';

import { ReviewButton } from './ReviewButton';

const NONE: ReviewInfo = { state: 'none' };
const DONE: ReviewInfo = { state: 'done', doneAt: '2026-12-02T10:00:00.000Z' };
const ACKNOWLEDGED: ReviewInfo = {
  state: 'acknowledged',
  doneAt: '2026-12-02T10:00:00.000Z',
  acknowledgedAt: '2026-12-02T10:05:00.000Z',
};

describe('ReviewButton', () => {
  it('says Mark reviewed when the PR has no mark, and asks for done on a click', async () => {
    const onChange = vi.fn(async () => {});
    const user = userEvent.setup();
    render(<ReviewButton review={NONE} onChange={onChange} />);

    const button = screen.getByRole('button', { name: 'Mark reviewed' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await user.click(button);

    expect(onChange).toHaveBeenCalledExactlyOnceWith('done');
  });

  it('says Reviewed when the PR is done, and asks for none on a click', async () => {
    const onChange = vi.fn(async () => {});
    const user = userEvent.setup();
    render(<ReviewButton review={DONE} onChange={onChange} />);

    const button = screen.getByRole('button', { name: 'Reviewed' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await user.click(button);

    expect(onChange).toHaveBeenCalledExactlyOnceWith('none');
  });

  it('says Picked up by Bot once a bot took the mark, and asks for none on a click', async () => {
    const onChange = vi.fn(async () => {});
    const user = userEvent.setup();
    render(<ReviewButton review={ACKNOWLEDGED} onChange={onChange} />);

    const button = screen.getByRole('button', { name: 'Picked up by Bot' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await user.click(button);

    expect(onChange).toHaveBeenCalledExactlyOnceWith('none');
  });

  it('puts the PR label after the text in its name, so the buttons of a list tell apart', () => {
    render(<ReviewButton review={NONE} label="octo/alpha#1" onChange={async () => {}} />);

    expect(screen.getByRole('button', { name: 'Mark reviewed octo/alpha#1' })).toHaveTextContent(
      'Mark reviewed',
    );
  });

  it('ignores clicks while the change is going through, and works again after', async () => {
    let finish: () => void = () => {};
    const onChange = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const user = userEvent.setup();
    render(<ReviewButton review={NONE} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    await user.click(screen.getByRole('button', { name: 'Mark reviewed' }));

    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(onChange).toHaveBeenCalledTimes(1);

    finish();
    await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
    await user.click(screen.getByRole('button'));
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('works again when the change fails, so a retry is possible', async () => {
    const onChange = vi.fn(async () => {
      throw new Error('boom');
    });
    const user = userEvent.setup();
    render(<ReviewButton review={NONE} onChange={onChange} />);

    await user.click(screen.getByRole('button'));

    await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
    expect(screen.getByRole('button')).toHaveTextContent('Mark reviewed');
  });
});
