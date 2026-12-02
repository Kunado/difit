import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { afterEach, describe, expect, it } from 'vitest';

import { PWA_FILES, removePwaFilesFromBuild } from './site-public-files.js';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeOutDir(files: string[]): string {
  const outDir = mkdtempSync(join(tmpdir(), 'difit-site-'));
  tempDirs.push(outDir);
  for (const file of files) {
    mkdirSync(join(outDir, file, '..'), { recursive: true });
    writeFileSync(join(outDir, file), 'x');
  }
  return outDir;
}

const names = (dir: string) => readdirSync(dir).sort();

describe('removePwaFilesFromBuild', () => {
  it('names the manifest and both icons, which only the client build ships', () => {
    expect([...PWA_FILES].sort()).toEqual(['icon-192.png', 'icon-512.png', 'manifest.webmanifest']);
  });

  it('removes the manifest and the icons from the site build and keeps everything else', () => {
    const outDir = makeOutDir([
      'index.html',
      'favicon.svg',
      'logo.png',
      'manifest.webmanifest',
      'icon-192.png',
      'icon-512.png',
      'site-data/manifest.json',
    ]);

    removePwaFilesFromBuild(outDir);

    expect(names(outDir)).toEqual(['favicon.svg', 'index.html', 'logo.png', 'site-data']);
    expect(names(join(outDir, 'site-data'))).toEqual(['manifest.json']);
  });

  it('is fine when the files are not there', () => {
    const outDir = makeOutDir(['index.html']);

    expect(() => removePwaFilesFromBuild(outDir)).not.toThrow();
    expect(names(outDir)).toEqual(['index.html']);
  });
});
