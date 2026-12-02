import { rmSync } from 'fs';
import { join } from 'path';

/**
 * The installable-app files in public/. The multi-session and single servers serve them
 * from the client build; the site build shares public/ but is not the app, so it drops them.
 */
export const PWA_FILES = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

/**
 * Removes the PWA files from a build output folder.
 *
 * @param {string} outDir
 */
export function removePwaFilesFromBuild(outDir) {
  for (const file of PWA_FILES) {
    rmSync(join(outDir, file), { force: true });
  }
}
