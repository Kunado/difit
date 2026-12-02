import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { describe, expect, it } from 'vitest';

// Paths are from the repository root, where vitest runs.
// The installable-app files: public/ is copied into the client build, and the client page
// at src/client/index.html points to them. They are fetched from /s/<id>/ pages too, so
// every path is absolute from the root.
const PUBLIC_DIR = join(process.cwd(), 'public');
const INDEX_HTML = readFileSync(join(process.cwd(), 'src/client/index.html'), 'utf8');

const PNG_SIGNATURE = '89504e470d0a1a0a';

function pngSize(file: string): { signature: string; width: number; height: number } {
  const bytes = readFileSync(join(PUBLIC_DIR, file));
  return {
    signature: bytes.subarray(0, 8).toString('hex'),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

describe('public/manifest.webmanifest', () => {
  const manifest: unknown = JSON.parse(
    readFileSync(join(PUBLIC_DIR, 'manifest.webmanifest'), 'utf8'),
  );

  it('names the app and starts it at the root, as a standalone window', () => {
    expect(manifest).toMatchObject({
      name: 'difit',
      short_name: 'difit',
      start_url: '/',
      scope: '/',
      display: 'standalone',
    });
  });

  it('lists the 192 and 512 pixel PNG icons by root-absolute paths', () => {
    expect(manifest).toMatchObject({
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
    const { icons } = manifest as { icons: Array<{ src: string }> };
    expect(icons).toHaveLength(2);
  });
});

describe('the icon files', () => {
  it.each([192, 512])('icon-%i.png is a PNG of exactly that many pixels square', (size) => {
    expect(pngSize(`icon-${size}.png`)).toEqual({
      signature: PNG_SIGNATURE,
      width: size,
      height: size,
    });
  });
});

describe('src/client/index.html', () => {
  it('links the manifest and the touch icon by root-absolute paths', () => {
    expect(INDEX_HTML).toMatch(/<link\s+rel="manifest"\s+href="\/manifest\.webmanifest"\s*\/?>/);
    expect(INDEX_HTML).toMatch(/<link\s+rel="apple-touch-icon"\s+href="\/icon-192\.png"\s*\/?>/);
  });

  it('registers no service worker', () => {
    expect(INDEX_HTML).not.toMatch(/serviceWorker/i);
    expect(readdirSync(PUBLIC_DIR).filter((name) => /^(sw|service-?worker)/i.test(name))).toEqual(
      [],
    );
  });
});
