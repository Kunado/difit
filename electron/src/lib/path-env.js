// The PATH and env of the server the app starts. An app opened from the Dock has the minimal
// PATH of launchd, which has neither gh (Homebrew) nor what the login shell adds.
import { dirname } from 'node:path';

const HOMEBREW_AND_LOCAL = ['/opt/homebrew/bin', '/usr/local/bin'];

const folders = (path) => (path ?? '').split(':').filter((folder) => folder.trim() !== '');

// The PATH it has, then the login shell's, then Homebrew and /usr/local/bin, then the folder
// of GH_BIN: the order it has comes first, and no folder is listed twice.
export function serverPath({ pathEnv, shellPath, ghBin }) {
  const gh = ghBin?.trim();
  const all = [
    ...folders(pathEnv),
    ...folders(shellPath),
    ...HOMEBREW_AND_LOCAL,
    ...(gh ? [dirname(gh)] : []),
  ];
  return [...new Set(all)].join(':');
}

// ELECTRON_RUN_AS_NODE is for the server only: with it, the Electron binary runs the CLI as
// Node. The app's own env is not changed. DIFIT_APP_CLI names the CLI that serve-entry.js runs:
// it is in the env (not in the arguments) so the server's own background child gets it too.
export function serverEnv({ env, path, cli }) {
  const copy = { ...env, PATH: path, ELECTRON_RUN_AS_NODE: '1' };
  delete copy.DIFIT_APP_CLI;
  if (cli) {
    copy.DIFIT_APP_CLI = cli;
  }
  return copy;
}
