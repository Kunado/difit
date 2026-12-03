import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  classifyProbe,
  decideLaunch,
  isDifitMultiServer,
  isProcessAlive,
  probeErrorCode,
  parseServeOutput,
} from '../src/lib/launch.js';

const INFO = { app: 'difit', mode: 'multi', version: '4.0.0', pid: 123, prList: {} };

test('only the multi-session difit server counts, and with a pid when one is asked for', () => {
  assert.equal(isDifitMultiServer(INFO), true);
  assert.equal(isDifitMultiServer(INFO, 123), true);
  assert.equal(isDifitMultiServer(INFO, 999), false);
  for (const info of [
    null,
    undefined,
    'difit',
    [],
    {},
    { ...INFO, app: 'other' },
    { ...INFO, mode: 'single' },
    { app: 'difit' },
  ]) {
    assert.equal(isDifitMultiServer(info), false, JSON.stringify(info));
  }
});

test('classifies the answer of GET /api/server-info', () => {
  assert.equal(classifyProbe({ status: 200, body: JSON.stringify(INFO) }), 'difit-multi');
  assert.equal(classifyProbe({ status: 200, body: JSON.stringify({ app: 'x' }) }), 'other');
  assert.equal(classifyProbe({ status: 200, body: 'not json' }), 'other');
  assert.equal(classifyProbe({ status: 404, body: JSON.stringify(INFO) }), 'other');
  assert.equal(classifyProbe({ status: 500, body: '' }), 'other');
  assert.equal(classifyProbe({ error: 'ECONNREFUSED' }), 'refused');
  assert.equal(classifyProbe({ error: 'TIMEOUT' }), 'no-answer');
  assert.equal(classifyProbe({ error: 'ECONNRESET' }), 'no-answer');
});

const STATE = {
  host: '127.0.0.1',
  port: 4966,
  pid: 123,
  version: '4.0.0',
  startedAt: '2026-12-03T00:00:00.000Z',
};

test('attaches to the running server of the state file, without starting another', () => {
  assert.deepEqual(decideLaunch({ state: STATE, probe: 'difit-multi', pidMatches: true }), {
    action: 'attach',
    origin: 'http://127.0.0.1:4966',
  });
});

test('starts a server when there is no state file, or it is stale', () => {
  assert.deepEqual(decideLaunch({ state: null, probe: undefined, pidMatches: false }), {
    action: 'start',
  });
  for (const probe of ['refused', 'other']) {
    assert.deepEqual(decideLaunch({ state: STATE, probe, pidMatches: false }), { action: 'start' });
  }
});

test('starts when the port answers as a difit server of another pid, so the state file is stale', () => {
  assert.deepEqual(decideLaunch({ state: STATE, probe: 'difit-multi', pidMatches: false }), {
    action: 'start',
  });
});

test('does not start a second server on top of one that lives but gives no answer', () => {
  assert.deepEqual(decideLaunch({ state: STATE, probe: 'no-answer', pidMatches: false }), {
    action: 'error',
    key: 'server-not-answering',
    origin: 'http://127.0.0.1:4966',
  });
});

test('reads the JSON difit serve --background prints once the server is ready', () => {
  const out = JSON.stringify({ port: 4966, url: 'http://localhost:4966', pid: 321 });
  assert.deepEqual(parseServeOutput(`${out}\n`), {
    port: 4966,
    url: 'http://localhost:4966',
    pid: 321,
  });
  assert.deepEqual(parseServeOutput(`noise\n${out}\n`), {
    port: 4966,
    url: 'http://localhost:4966',
    pid: 321,
  });
});

test('rejects output without that JSON', () => {
  for (const out of [
    '',
    'started',
    '{"port":"x","url":"u","pid":1}',
    '{"port":1}',
    '[]',
    JSON.stringify({ port: 4966, url: 'javascript:alert(1)', pid: 1 }),
  ]) {
    assert.equal(parseServeOutput(out), null, out);
  }
});

test('starts when the pid of the state file is gone, even if the port gives no answer', () => {
  assert.deepEqual(
    decideLaunch({ state: STATE, probe: 'no-answer', pidMatches: false, pidAlive: false }),
    { action: 'start' },
  );
  assert.deepEqual(
    decideLaunch({ state: STATE, probe: 'other', pidMatches: false, pidAlive: false }),
    { action: 'start' },
  );
  assert.equal(
    decideLaunch({ state: STATE, probe: 'no-answer', pidMatches: false, pidAlive: true }).action,
    'error',
  );
});

test('a pid is alive unless signal 0 says there is no such process (EPERM: it lives)', () => {
  const killWith = (code) => () => {
    throw Object.assign(new Error(code), { code });
  };
  assert.equal(
    isProcessAlive(321, () => true),
    true,
  );
  assert.equal(isProcessAlive(321, killWith('ESRCH')), false);
  assert.equal(isProcessAlive(321, killWith('EPERM')), true);
  assert.equal(isProcessAlive(321, killWith('EINVAL')), true);
});

test('the code of a failed probe: its own, or the one all the errors of an AggregateError share', () => {
  const refused = Object.assign(new Error('r'), { code: 'ECONNREFUSED' });
  assert.equal(probeErrorCode(refused), 'ECONNREFUSED');
  assert.equal(probeErrorCode(new AggregateError([refused, refused])), 'ECONNREFUSED');
  const timeout = Object.assign(new Error('t'), { code: 'ETIMEDOUT' });
  assert.equal(probeErrorCode(new AggregateError([refused, timeout])), 'ERROR');
  assert.equal(probeErrorCode(new AggregateError([])), 'ERROR');
  assert.equal(probeErrorCode(new Error('x')), 'ERROR');
  assert.equal(probeErrorCode(undefined), 'ERROR');
});
