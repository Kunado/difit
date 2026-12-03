// Where `difit serve` records the server it runs (see src/cli/server-state.ts of difit), and
// how to read that file. DIFIT_CONFIG_DIR moves the folder, as it does for difit itself.
import { join } from 'node:path';

export function serverStatePath({ env, home }) {
  const configDir = env.DIFIT_CONFIG_DIR?.trim();
  return join(configDir || join(home, '.difit'), 'server.json');
}

// The same checks as difit's own parser: a file with a field of the wrong type is no state.
export function parseServerState(raw) {
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  const { host, port, pid, version, startedAt } = value;
  return typeof host === 'string' &&
    Number.isInteger(port) &&
    Number.isInteger(pid) &&
    typeof version === 'string' &&
    typeof startedAt === 'string'
    ? { host, port, pid, version, startedAt }
    : null;
}

export const serverOrigin = (state) => `http://${state.host}:${state.port}`;
