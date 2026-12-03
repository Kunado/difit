import assert from 'node:assert/strict';
import { test } from 'node:test';

import { errorInfo, errorPageHtml } from '../src/lib/errors.js';

test('a missing clone says what happened, and what to do', () => {
  const info = errorInfo('repo-missing', { dir: '/nope' });
  assert.match(info.cause, /\/nope/);
  assert.ok(info.steps.some((step) => /DIFIT_REPO_DIR/.test(step)));
});

test('a clone without the built CLI says how to build it', () => {
  const info = errorInfo('cli-missing', { dir: '/c', cli: '/c/dist/cli/index.js' });
  assert.match(info.cause, /dist\/cli\/index\.js/);
  assert.ok(info.steps.some((step) => /pnpm run build/.test(step)));
});

test('no clone folder says where it is set', () => {
  const info = errorInfo('no-repo-dir');
  assert.ok(info.steps.some((step) => /DIFIT_REPO_DIR/.test(step)));
  assert.ok(info.steps.some((step) => /difit-repo\.json/.test(step)));
});

test('a server that did not start shows the reason it gave', () => {
  const info = errorInfo('start-failed', { detail: 'Port already in use' });
  assert.match(info.cause, /Port already in use/);
});

test('a server that is up but not answering is not restarted blindly', () => {
  const info = errorInfo('server-not-answering', { origin: 'http://127.0.0.1:4966' });
  assert.match(info.cause, /4966/);
  assert.ok(info.steps.some((step) => /difit stop/.test(step)));
});

test('a stopped server says so, and a restart is the way back', () => {
  const info = errorInfo('server-stopped');
  assert.match(info.title, /stopped/i);
});

test('an unknown key still gives a page, with the detail', () => {
  const info = errorInfo('something-else', { detail: 'boom' });
  assert.match(info.cause, /boom/);
});

test('the error page has the title, the cause, the steps, and a retry button', () => {
  const html = errorPageHtml(errorInfo('cli-missing', { dir: '/c', cli: '/c/dist/cli/index.js' }));
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /id="retry"/);
  assert.match(html, /pnpm run build/);
});

test('the error page escapes what it shows, and loads no script from outside', () => {
  const html = errorPageHtml(
    errorInfo('start-failed', { detail: '<script>alert(1)</script>&"\'' }),
  );
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;&amp;&quot;&#39;/);
  assert.match(html, /Content-Security-Policy/);
  assert.ok(!/<script[^>]+src=/i.test(html));
});
