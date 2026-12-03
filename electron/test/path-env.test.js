import assert from 'node:assert/strict';
import { test } from 'node:test';

import { serverEnv, serverPath } from '../src/lib/path-env.js';

test('adds the login shell PATH, Homebrew, and /usr/local/bin to a minimal PATH, keeping its order first', () => {
  assert.equal(
    serverPath({ pathEnv: '/usr/bin:/bin', shellPath: '/Users/me/.nodenv/shims:/usr/bin' }),
    '/usr/bin:/bin:/Users/me/.nodenv/shims:/opt/homebrew/bin:/usr/local/bin',
  );
});

test('still finds Homebrew without a login shell PATH', () => {
  assert.equal(
    serverPath({ pathEnv: '/usr/bin:/bin' }),
    '/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin',
  );
  assert.equal(serverPath({}), '/opt/homebrew/bin:/usr/local/bin');
});

test('adds the folder of GH_BIN, and no folder twice', () => {
  assert.equal(
    serverPath({ pathEnv: '/usr/bin', ghBin: '/Users/me/bin/gh' }),
    '/usr/bin:/opt/homebrew/bin:/usr/local/bin:/Users/me/bin',
  );
  assert.equal(
    serverPath({ pathEnv: '/opt/homebrew/bin:/usr/bin', ghBin: '/opt/homebrew/bin/gh' }),
    '/opt/homebrew/bin:/usr/bin:/usr/local/bin',
  );
});

test('drops empty entries and a blank GH_BIN', () => {
  assert.equal(
    serverPath({ pathEnv: ':/usr/bin::', shellPath: '', ghBin: '  ' }),
    '/usr/bin:/opt/homebrew/bin:/usr/local/bin',
  );
});

test('the server env has ELECTRON_RUN_AS_NODE and the PATH, and keeps DIFIT_CONFIG_DIR and the rest', () => {
  const env = { HOME: '/Users/me', DIFIT_CONFIG_DIR: '/tmp/cfg', PATH: '/usr/bin' };
  assert.deepEqual(serverEnv({ env, path: '/usr/bin:/opt/homebrew/bin' }), {
    HOME: '/Users/me',
    DIFIT_CONFIG_DIR: '/tmp/cfg',
    PATH: '/usr/bin:/opt/homebrew/bin',
    ELECTRON_RUN_AS_NODE: '1',
  });
});

test('the server env is a copy: the env of the app itself never gets ELECTRON_RUN_AS_NODE', () => {
  const env = { PATH: '/usr/bin' };
  serverEnv({ env, path: '/x' });
  assert.deepEqual(env, { PATH: '/usr/bin' });
});

test('the server env names the CLI to run for the entry script when one is given', () => {
  const env = { PATH: '/usr/bin' };
  assert.deepEqual(serverEnv({ env, path: '/x', cli: '/clone/dist/cli/index.js' }), {
    PATH: '/x',
    ELECTRON_RUN_AS_NODE: '1',
    DIFIT_APP_CLI: '/clone/dist/cli/index.js',
  });
});

test('a DIFIT_APP_CLI of the caller is replaced, and dropped when no CLI is given', () => {
  const env = { PATH: '/usr/bin', DIFIT_APP_CLI: '/old/index.js' };
  assert.equal(serverEnv({ env, path: '/x', cli: '/new/index.js' }).DIFIT_APP_CLI, '/new/index.js');
  assert.equal('DIFIT_APP_CLI' in serverEnv({ env, path: '/x' }), false);
});
