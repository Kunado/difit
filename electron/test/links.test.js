import assert from 'node:assert/strict';
import { test } from 'node:test';

import { allowedOrigins, linkTarget } from '../src/lib/links.js';

const ORIGINS = allowedOrigins('http://127.0.0.1:4966');

test('the app stays on its own server, by 127.0.0.1 or localhost, on its port', () => {
  assert.deepEqual(ORIGINS, ['http://127.0.0.1:4966', 'http://localhost:4966']);
  assert.deepEqual(allowedOrigins('http://localhost:5000'), [
    'http://127.0.0.1:5000',
    'http://localhost:5000',
  ]);
});

test('a page of the server opens inside the window', () => {
  for (const url of [
    'http://127.0.0.1:4966/',
    'http://127.0.0.1:4966/s/0123456789abcdef/',
    'http://localhost:4966/s/0123456789abcdef/?x=1#top',
  ]) {
    assert.equal(linkTarget(url, ORIGINS), 'internal', url);
  }
});

test('a web page elsewhere, such as the PR on GitHub, goes to the default browser', () => {
  for (const url of [
    'https://github.com/octo/alpha/pull/1',
    'http://example.com/',
    'http://127.0.0.1:4967/',
    'http://localhost:80/',
    'https://127.0.0.1:4966/',
    'http://127.0.0.1.evil.example:4966/',
    'http://127.0.0.1:4966@evil.example/',
  ]) {
    assert.equal(linkTarget(url, ORIGINS), 'external', url);
  }
});

test('anything that is not http or https is refused', () => {
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'file:///etc/passwd',
    'ftp://example.com/',
    'mailto:me@example.com',
    'not a url',
    '',
  ]) {
    assert.equal(linkTarget(url, ORIGINS), 'blocked', url);
  }
});
