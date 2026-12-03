// Where the difit clone is. The app holds no difit code: it runs dist/cli/index.js of a clone.
import { join } from 'node:path';

export const REPO_CONFIG_FILE = 'difit-repo.json';

// difit-repo.json: { "repoDir": "/path/to/difit" }, written when the app is built.
export function parseRepoConfig(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  return typeof value === 'object' &&
    value !== null &&
    typeof value.repoDir === 'string' &&
    value.repoDir !== ''
    ? value.repoDir
    : null;
}

// DIFIT_REPO_DIR first, then difit-repo.json.
export function resolveRepoDir({ env, configRaw }) {
  return env.DIFIT_REPO_DIR?.trim() || parseRepoConfig(configRaw) || null;
}

export function checkRepo({ dir, isDirectory, isFile }) {
  if (!dir) {
    return { ok: false, key: 'no-repo-dir' };
  }
  if (!isDirectory(dir)) {
    return { ok: false, key: 'repo-missing', dir };
  }
  const cli = join(dir, 'dist', 'cli', 'index.js');
  if (!isFile(cli)) {
    return { ok: false, key: 'cli-missing', dir, cli };
  }
  return { ok: true, cli };
}
