import assert from 'node:assert/strict';
import { test } from 'node:test';

import { recoveredUrl, sessionPageState } from '../src/lib/recovery.js';

test('goes back to the page that was open, on the new server', () => {
  assert.equal(
    recoveredUrl('http://127.0.0.1:4966/s/0123456789abcdef/?x=1#top', 'http://127.0.0.1:5000'),
    'http://127.0.0.1:5000/s/0123456789abcdef/?x=1#top',
  );
  assert.equal(
    recoveredUrl('http://localhost:4966/', 'http://127.0.0.1:4967'),
    'http://127.0.0.1:4967/',
  );
});

test('opens the list when there is no usable page to go back to', () => {
  for (const url of [undefined, '', 'not a url', 'data:text/html,x', 'file:///x', 'javascript:1']) {
    assert.equal(recoveredUrl(url, 'http://127.0.0.1:5000'), 'http://127.0.0.1:5000/', String(url));
  }
});

const ID = '0123456789abcdef';
const PAGE = `http://localhost:4966/s/${ID}/?x=1`;

test('a page that is not a session page needs no wait', () => {
  for (const url of [undefined, 'http://localhost:4966/', 'http://localhost:4966/s/abc/', 'x']) {
    assert.equal(sessionPageState(url, []), 'none', String(url));
  }
});

test('a session page waits while its session is being restored, and is back when it is open', () => {
  assert.equal(sessionPageState(PAGE, [{ id: ID, status: 'restoring' }]), 'restoring');
  assert.equal(sessionPageState(PAGE, [{ id: ID, status: 'open' }]), 'open');
  assert.equal(
    sessionPageState(`http://localhost:4966/s/${ID}`, [{ id: ID, status: 'open' }]),
    'open',
  );
});

test('a session page whose session is gone or failed goes back to the list', () => {
  assert.equal(sessionPageState(PAGE, [{ id: ID, status: 'failed' }]), 'gone');
  assert.equal(sessionPageState(PAGE, [{ id: 'fedcba9876543210', status: 'open' }]), 'gone');
  assert.equal(sessionPageState(PAGE, []), 'gone');
});

test('a list of sessions that could not be read counts as not restored yet', () => {
  for (const sessions of [undefined, null, 'x', {}]) {
    assert.equal(sessionPageState(PAGE, sessions), 'restoring');
  }
  assert.equal(sessionPageState(PAGE, [null, 1, { id: ID, status: 'open' }]), 'open');
});
