import { describe, expect, it } from 'vitest';

import { parseReview, stringField, webUrl } from './sessionInfo';

describe('parseReview', () => {
  it('reads a done review with the time it was marked', () => {
    expect(parseReview({ state: 'done', doneAt: '2026-12-02T10:00:00.000Z' })).toEqual({
      state: 'done',
      doneAt: '2026-12-02T10:00:00.000Z',
    });
  });

  it('reads an acknowledged review with both times', () => {
    expect(
      parseReview({
        state: 'acknowledged',
        doneAt: '2026-12-02T10:00:00.000Z',
        acknowledgedAt: '2026-12-02T10:05:00.000Z',
      }),
    ).toEqual({
      state: 'acknowledged',
      doneAt: '2026-12-02T10:00:00.000Z',
      acknowledgedAt: '2026-12-02T10:05:00.000Z',
    });
  });

  it('reads none, and drops a time that came with it', () => {
    expect(parseReview({ state: 'none' })).toEqual({ state: 'none' });
    expect(parseReview({ state: 'none', doneAt: '2026-12-02T10:00:00.000Z' })).toEqual({
      state: 'none',
    });
  });

  it('keeps a done review whose time is missing or not a string, without the time', () => {
    expect(parseReview({ state: 'done' })).toEqual({ state: 'done' });
    expect(parseReview({ state: 'done', doneAt: 5 })).toEqual({ state: 'done' });
  });

  it('treats a missing review, a non-object, or an unknown state as none', () => {
    for (const value of [
      undefined,
      null,
      'done',
      3,
      [],
      {},
      { state: 'in-progress' },
      { state: 1 },
    ]) {
      expect(parseReview(value), JSON.stringify(value)).toEqual({ state: 'none' });
    }
  });
});

describe('webUrl', () => {
  it('keeps an http or https URL', () => {
    expect(webUrl('https://github.com/octo/alpha/pull/1')).toBe(
      'https://github.com/octo/alpha/pull/1',
    );
    expect(webUrl('http://localhost:3000/x')).toBe('http://localhost:3000/x');
  });

  it('drops anything else, because a link that opens in a new tab must not run a script', () => {
    for (const value of [
      undefined,
      '',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'ftp://example.com/x',
      '/s/aaaaaaaaaaaaaaaa/',
      'not a url',
    ]) {
      expect(webUrl(value), String(value)).toBeUndefined();
    }
  });
});

describe('stringField', () => {
  it('reads a string field, and nothing else', () => {
    expect(stringField({ a: 'x' }, 'a')).toBe('x');
    expect(stringField({ a: 1 }, 'a')).toBeUndefined();
    expect(stringField({ a: null }, 'a')).toBeUndefined();
    expect(stringField({}, 'a')).toBeUndefined();
  });
});
