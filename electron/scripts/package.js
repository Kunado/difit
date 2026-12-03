// Builds difit.app for this Mac (darwin, arm64), unsigned, into electron/dist/.
// The app holds no difit code: difit-repo.json, written here, says where the clone is.
// DIFIT_REPO_DIR at build time overrides the default folder; at run time it overrides the file.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_REPO_DIR = '/Users/naoki.saruta/dev/src/github.com/kunado/difit';
const repoDir = process.env.DIFIT_REPO_DIR?.trim() || DEFAULT_REPO_DIR;

fs.writeFileSync(path.join(root, 'difit-repo.json'), `${JSON.stringify({ repoDir }, null, 2)}\n`);
console.log(`difit-repo.json: ${repoDir}`);

const run = (command, args) => {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) {
    console.error(result.error.message);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

run(process.execPath, [path.join(root, 'scripts', 'make-icns.js')]);
run(path.join(root, 'node_modules', '.bin', 'electron-packager'), [
  '.',
  'difit',
  '--platform=darwin',
  '--arch=arm64',
  '--out=dist',
  '--overwrite',
  // The app has no runtime dependencies: skip pruning (it breaks on pnpm's layout) and leave node_modules out.
  '--no-prune',
  '--ignore=^/node_modules($|/)',
  '--icon=assets/icon.icns',
  '--ignore=^/test($|/)',
  '--ignore=^/scripts($|/)',
  '--ignore=^/dist($|/)',
  '--ignore=^/assets/icon\\.png$',
  '--ignore=^/pnpm-lock\\.yaml$',
]);
