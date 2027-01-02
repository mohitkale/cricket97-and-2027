import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { type Plugin, transformWithEsbuild } from 'vite';
import { productionAsset } from '../src/render/packed.ts';

export const OFFLINE_STARTUP = [
  'offline-client.js',
  'offline-worker.js',
  'manifest.webmanifest',
  'pwa-192.png',
  'pwa-512.png',
  'legacy/index.html',
] as const;

const root = resolve(import.meta.dirname, '..');
const paths = new Set(['/index.html', '/play/index.html', '/legacy/index.html']);
const iconSizes = [192, 512];

export function offlineSupport(): Plugin {
  let base = '/';
  return {
    name: 'cricket-offline',
    apply: 'build',
    enforce: 'post',
    // Emit the release files while computing the cache revision. Never ship
    // a second, uncompressed copy of the models or the source HDR skies.
    config: () => ({ build: { copyPublicDir: false } }),
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_, { path }) {
        if (!paths.has(path)) return;
        return [
          { tag: 'link', attrs: { rel: 'manifest', href: `${base}manifest.webmanifest` } },
          { tag: 'link', attrs: { rel: 'icon', href: `${base}pwa-192.png` } },
          { tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${base}pwa-192.png` } },
          { tag: 'script', attrs: { type: 'module', src: `${base}offline-client.js` } },
        ];
      },
    },
    async generateBundle(_, bundle) {
      const menu = bundle['index.html'];
      if (menu?.type !== 'asset' || typeof menu.source !== 'string')
        throw new Error('Missing built lobby for the offline cache');
      const menus = Array.from(
        menu.source.matchAll(/\b(?:src|href)="([^"]+\.(?:js|css))"/g),
        (match) => match[1],
      ).flatMap((url) => (url?.startsWith(base) ? [url.slice(base.length)] : []));
      if (!menus.length) throw new Error('The offline cache needs the lobby script and styles');
      const shell = [
        ...new Set([
          './',
          'play/',
          'legacy/',
          'offline-client.js',
          'manifest.webmanifest',
          ...iconSizes.map((size) => `pwa-${size}.png`),
          ...menus,
        ]),
      ];
      const clientFile = resolve(root, 'src/platform/offline-client.ts');
      const workerFile = resolve(root, 'src/platform/offline-worker.ts');
      const client = readFileSync(clientFile, 'utf8').replace(
        "'__CRICKET_SCOPE__'",
        JSON.stringify(base),
      );
      const worker = readFileSync(workerFile, 'utf8');
      const icon = readFileSync(resolve(root, 'assets/src/pwa/cricket-icon.svg'));
      const hash = createHash('sha256').update(client).update(worker).update(icon);
      for (const name of Object.keys(bundle).sort()) {
        const entry = bundle[name];
        if (entry) hash.update(name).update(entry.type === 'asset' ? entry.source : entry.code);
      }
      const publicDir = resolve(root, 'public');
      const files = readdirSync(publicDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => resolve(entry.parentPath, entry.name))
        .sort();
      for (const file of files) {
        const path = relative(publicDir, file).replaceAll('\\', '/');
        if (path.startsWith('assets/ground/skies/') && path.endsWith('.hdr')) continue;
        const bytes = readFileSync(file);
        const fileName = path.endsWith('.glb') ? productionAsset(path) : path;
        const source = path.endsWith('.glb') ? gzipSync(bytes, { level: 9 }) : bytes;
        this.emitFile({ type: 'asset', fileName, source });
        hash.update(fileName).update(source);
      }
      const revision = hash.digest('hex').slice(0, 16);
      const options = { format: 'iife', minify: true, target: 'es2022' } as const;
      const [clientCode, workerCode] = await Promise.all([
        transformWithEsbuild(client.replace('__CRICKET_REVISION__', revision), clientFile, options),
        transformWithEsbuild(
          worker
            .replace('__CRICKET_REVISION__', revision)
            .replace("'__CRICKET_SHELL__'", JSON.stringify(shell.join('|'))),
          workerFile,
          options,
        ),
      ]);
      this.emitFile({ type: 'asset', fileName: 'offline-client.js', source: clientCode.code });
      this.emitFile({ type: 'asset', fileName: 'offline-worker.js', source: workerCode.code });
      for (const size of iconSizes) {
        const source = await sharp(icon).resize(size, size).png({ palette: true }).toBuffer();
        this.emitFile({ type: 'asset', fileName: `pwa-${size}.png`, source });
      }
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: JSON.stringify({
          id: base,
          name: 'Cricket: Then. Now. Always.',
          short_name: 'Cricket',
          start_url: './',
          scope: './',
          display: 'standalone',
          background_color: '#102018',
          theme_color: '#102018',
          icons: iconSizes.map((size) => ({
            src: `pwa-${size}.png`,
            sizes: `${size}x${size}`,
            type: 'image/png',
            purpose: 'any maskable',
          })),
        }),
      });
    },
  };
}
