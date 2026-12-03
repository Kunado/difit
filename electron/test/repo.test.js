import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkRepo, parseRepoConfig, resolveRepoDir } from '../src/lib/repo.js';

test('reads the clone folder from difit-repo.json', () => {
  assert.equal(parseRepoConfig('{"repoDir":"/Users/me/difit"}'), '/Users/me/difit');
});

test('ignores a difit-repo.json that is missing, broken, or without a folder', () => {
  for (const raw of [undefined, '', 'nope', '[]', '{}', '{"repoDir":""}', '{"repoDir":1}']) {
    assert.equal(parseRepoConfig(raw), null, String(raw));
  }
});

test('DIFIT_REPO_DIR wins over difit-repo.json', () => {
  assert.equal(
    resolveRepoDir({
      env: { DIFIT_REPO_DIR: '/tmp/clone' },
      configRaw: '{"repoDir":"/Users/me/difit"}',
    }),
    '/tmp/clone',
  );
});

test('difit-repo.json is used when DIFIT_REPO_DIR is unset or blank', () => {
  const configRaw = '{"repoDir":"/Users/me/difit"}';
  assert.equal(resolveRepoDir({ env: {}, configRaw }), '/Users/me/difit');
  assert.equal(resolveRepoDir({ env: { DIFIT_REPO_DIR: '  ' }, configRaw }), '/Users/me/difit');
});

test('there is no folder when neither says one', () => {
  assert.equal(resolveRepoDir({ env: {}, configRaw: undefined }), null);
});

test('a clone with dist/cli/index.js is ready, and the CLI path is that file', () => {
  const files = new Set(['/c/dist/cli/index.js']);
  assert.deepEqual(
    checkRepo({
      dir: '/c',
      isDirectory: (p) => p === '/c',
      isFile: (p) => files.has(p),
    }),
    { ok: true, cli: '/c/dist/cli/index.js' },
  );
});

test('says why a clone cannot start: no folder given, folder missing, or CLI not built', () => {
  assert.deepEqual(checkRepo({ dir: null, isDirectory: () => true, isFile: () => true }), {
    ok: false,
    key: 'no-repo-dir',
  });
  assert.deepEqual(checkRepo({ dir: '/nope', isDirectory: () => false, isFile: () => false }), {
    ok: false,
    key: 'repo-missing',
    dir: '/nope',
  });
  assert.deepEqual(checkRepo({ dir: '/c', isDirectory: () => true, isFile: () => false }), {
    ok: false,
    key: 'cli-missing',
    dir: '/c',
    cli: '/c/dist/cli/index.js',
  });
});
