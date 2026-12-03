import assert from 'node:assert/strict';
import { test } from 'node:test';

import { recoveredUrl } from '../src/lib/recovery.js';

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
