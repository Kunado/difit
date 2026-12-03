// Makes assets/icon.icns from assets/icon.png (512x512, taken from the git history: it was
// public/icon-512.png before it was removed) with sips and iconutil, which macOS has.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'assets', 'icon.png');
const output = path.join(root, 'assets', 'icon.icns');

// [name in the iconset, size in pixels]. 512x512@2x would need 1024 pixels, which the source lacks.
const SIZES = [
  ['icon_16x16.png', 16],
  ['icon_16x16@2x.png', 32],
  ['icon_32x32.png', 32],
  ['icon_32x32@2x.png', 64],
  ['icon_128x128.png', 128],
  ['icon_128x128@2x.png', 256],
  ['icon_256x256.png', 256],
  ['icon_256x256@2x.png', 512],
  ['icon_512x512.png', 512],
];

const iconset = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'difit-icon-')), 'icon.iconset');
fs.mkdirSync(iconset);
for (const [name, size] of SIZES) {
  execFileSync(
    'sips',
    ['-z', String(size), String(size), source, '--out', path.join(iconset, name)],
    {
      stdio: 'ignore',
    },
  );
}
execFileSync('iconutil', ['-c', 'icns', iconset, '-o', output]);
fs.rmSync(path.dirname(iconset), { recursive: true, force: true });
console.log(`icon.icns: ${output}`);
