import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseServerState, serverOrigin, serverStatePath } from '../src/lib/server-state.js';

test('server.json is in ~/.difit unless DIFIT_CONFIG_DIR says otherwise', () => {
  assert.equal(serverStatePath({ env: {}, home: '/Users/me' }), '/Users/me/.difit/server.json');
  assert.equal(
    serverStatePath({ env: { DIFIT_CONFIG_DIR: '/tmp/cfg' }, home: '/Users/me' }),
    '/tmp/cfg/server.json',
  );
});

test('a blank DIFIT_CONFIG_DIR is ignored, as difit itself does', () => {
  assert.equal(
    serverStatePath({ env: { DIFIT_CONFIG_DIR: '   ' }, home: '/Users/me' }),
    '/Users/me/.difit/server.json',
  );
  assert.equal(
    serverStatePath({ env: { DIFIT_CONFIG_DIR: ' /tmp/cfg ' }, home: '/Users/me' }),
    '/tmp/cfg/server.json',
  );
});

const STATE = {
  host: '127.0.0.1',
  port: 4966,
  pid: 123,
  version: '4.0.0',
  startedAt: '2026-12-03T00:00:00.000Z',
};

test('parses the state file difit serve writes', () => {
  assert.deepEqual(parseServerState(JSON.stringify(STATE)), STATE);
});

test('rejects a state file that is not JSON, not an object, or has a field of the wrong type', () => {
  for (const raw of [
    '',
    'not json',
    'null',
    '[]',
    '3',
    JSON.stringify({ ...STATE, port: '4966' }),
    JSON.stringify({ ...STATE, port: 1.5 }),
    JSON.stringify({ ...STATE, pid: 'x' }),
    JSON.stringify({ ...STATE, host: 1 }),
    JSON.stringify({ ...STATE, version: undefined }),
    JSON.stringify({ ...STATE, startedAt: null }),
  ]) {
    assert.equal(parseServerState(raw), null, raw);
  }
});

test('the origin of a state is its host and port', () => {
  assert.equal(serverOrigin(STATE), 'http://127.0.0.1:4966');
  assert.equal(serverOrigin({ ...STATE, host: 'localhost', port: 5000 }), 'http://localhost:5000');
});
