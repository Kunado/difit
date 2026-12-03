// What the app runs as Node (ELECTRON_RUN_AS_NODE) to start the difit CLI of the clone.
// commander takes an Electron binary for a packaged app and reads the script path as its
// first argument ("Invalid target commit-ish format"). defaultApp tells it the script is
// argv[1], as it is for node. difit's own background child runs this same file again, since
// it re-runs process.argv[1] with the same env.
import { pathToFileURL } from 'node:url';

const cli = process.env.DIFIT_APP_CLI;
if (!cli) {
  console.error('DIFIT_APP_CLI is not set: serve-entry.js is run by the difit app.');
  process.exit(2);
}
process.defaultApp = true;
await import(pathToFileURL(cli).href);
