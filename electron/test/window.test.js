import assert from 'node:assert/strict';
import { test } from 'node:test';

import { closeAction, healthStep } from '../src/lib/window.js';

test('closing the window only hides it, until the app is quitting', () => {
  assert.equal(closeAction({ quitting: false }), 'hide');
  assert.equal(closeAction({ quitting: true }), 'close');
});

test('one failed health check is not yet a stop; the second in a row asks for a restart', () => {
  assert.deepEqual(healthStep({ failures: 0 }, true), { failures: 0, restart: false });
  assert.deepEqual(healthStep({ failures: 0 }, false), { failures: 1, restart: false });
  assert.deepEqual(healthStep({ failures: 1 }, false), { failures: 2, restart: true });
});

test('an answer in between starts the count again', () => {
  assert.deepEqual(healthStep({ failures: 1 }, true), { failures: 0, restart: false });
});

test('the number of failures that asks for a restart can be set', () => {
  assert.deepEqual(healthStep({ failures: 2 }, false, 4), { failures: 3, restart: false });
  assert.deepEqual(healthStep({ failures: 3 }, false, 4), { failures: 4, restart: true });
});
