import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { CHANGELOG } from '../src/core/changelog.ts';
import { pl } from '../src/core/texts/pl.ts';

/*
 * Home-screen install + offline (spec §12), with no extra dependencies and no image files in
 * the repository: the icon is drawn here in code, the manifest and the service worker are
 * generated at build time from the list of built files.
 */

// --- Icon ------------------------------------------------------------------------------------

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

// The app's own colors (src/ui/styles/tokens.css): dark background, light text, action orange.
const BG = hex('#1F1713');
const BAR = hex('#F2E7D8');
const PLATE = hex('#DB5E1C');

/** Rounded rectangle in unit coordinates (0..1). */
interface Shape {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  r: number;
  color: RGB;
}

/*
 * A dumbbell, drawn in order (bar under the plates). Everything sits within the central 70%,
 * so the same icon also works as a "maskable" icon (Android crops to a circle).
 */
const SHAPES: Shape[] = [
  { x0: 0.17, y0: 0.475, x1: 0.83, y1: 0.525, r: 0.025, color: BAR },
  { x0: 0.21, y0: 0.39, x1: 0.27, y1: 0.61, r: 0.025, color: PLATE },
  { x0: 0.73, y0: 0.39, x1: 0.79, y1: 0.61, r: 0.025, color: PLATE },
  { x0: 0.285, y0: 0.32, x1: 0.365, y1: 0.68, r: 0.03, color: PLATE },
  { x0: 0.635, y0: 0.32, x1: 0.715, y1: 0.68, r: 0.03, color: PLATE },
];

function inside(s: Shape, x: number, y: number): boolean {
  if (x < s.x0 || x > s.x1 || y < s.y0 || y > s.y1) return false;
  const cx = Math.min(Math.max(x, s.x0 + s.r), s.x1 - s.r);
  const cy = Math.min(Math.max(y, s.y0 + s.r), s.y1 - s.r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= s.r ** 2;
}

/** RGBA pixels of the icon, anti-aliased with 4×4 supersampling. Opaque (iOS needs that). */
export function drawIcon(size: number): Uint8Array {
  const px = new Uint8Array(size * size * 4);
  const N = 4;
  for (let py = 0; py < size; py++) {
    for (let pxX = 0; pxX < size; pxX++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const x = (pxX + (sx + 0.5) / N) / size;
          const y = (py + (sy + 0.5) / N) / size;
          let c = BG;
          for (const s of SHAPES) if (inside(s, x, y)) c = s.color;
          acc[0]! += c[0];
          acc[1]! += c[1];
          acc[2]! += c[2];
        }
      }
      const o = (py * size + pxX) * 4;
      px[o] = Math.round(acc[0]! / (N * N));
      px[o + 1] = Math.round(acc[1]! / (N * N));
      px[o + 2] = Math.round(acc[2]! / (N * N));
      px[o + 3] = 255;
    }
  }
  return px;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(Buffer.from(type, 'ascii'), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Minimal PNG encoder (8-bit RGBA, no filtering). */
export function encodePng(size: number, rgba: Uint8Array): Uint8Array {
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, size);
  v.setUint32(4, size);
  ihdr.set([8, 6, 0, 0, 0], 8); // bit depth 8, RGBA, deflate, no filter method, no interlace
  const raw = new Uint8Array(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) raw.set(rgba.subarray(y * size * 4, (y + 1) * size * 4), y * (size * 4 + 1) + 1);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', new Uint8Array(deflateSync(raw, { level: 9 }))),
    chunk('IEND', new Uint8Array()),
  ];
  return Buffer.concat(parts);
}

export const ICON_SIZES = { 'icon-180.png': 180, 'icon-192.png': 192, 'icon-512.png': 512 } as const;

// --- Manifest --------------------------------------------------------------------------------

export function manifest(): string {
  return JSON.stringify(
    {
      name: pl.app.name,
      short_name: pl.app.name,
      description: pl.app.description,
      lang: 'pl',
      start_url: './',
      scope: './',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#EFE6DA',
      theme_color: '#EFE6DA',
      icons: [
        { src: './icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: './icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: './icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  );
}

// --- Version info --------------------------------------------------------------------------

/**
 * `version.json`: the published version and its changelog. The installed app fetches it (from
 * its own address only) to show what is new. Never cached by the service worker.
 */
export function versionJson(): string {
  return JSON.stringify({ version: CHANGELOG[0]!.version, changelog: CHANGELOG.slice(0, 20) }, null, 2);
}

// --- Service worker --------------------------------------------------------------------------

/**
 * Cache-first service worker for a fully static app. `files` are paths relative to the app
 * root. The version is a hash of every built file, so any change produces a new worker.
 */
export function serviceWorker(files: string[], version: string): string {
  return `/* Generated at build time (build/pwa.ts). Keeps an offline copy of the app. */
const CACHE = 'gym-app-${version}';
const FILES = ${JSON.stringify(['./', ...files.map((f) => `./${f}`)])};

// Saves this version for offline use — only if it is complete and consistent: every file comes
// straight from the server (a copy kept by the browser may be from an older version), and the
// start page must load only this version's files. Otherwise the update is skipped and the app
// keeps working on the version it has (it tries again later).
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const responses = await Promise.all(
        FILES.map(async (file) => {
          const response = await fetch(file, { cache: 'reload' });
          if (!response.ok) throw new Error(file + ': ' + response.status);
          return [file, response];
        }),
      );
      for (const [file, response] of responses) {
        if (file !== './' && file !== './index.html') continue;
        const used = (await response.clone().text()).match(/assets[/][^"'?#]+/g) || [];
        if (used.length === 0 || used.some((asset) => !FILES.includes('./' + asset)))
          throw new Error(file + ' belongs to another version');
      }
      const cache = await caches.open(CACHE);
      await Promise.all(responses.map(([file, response]) => cache.put(file, response)));
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('gym-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The app asks for this only when the user taps "Zaktualizuj".
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Version info must always come from the network ("Sprawdź aktualizacje").
  if (url.pathname.endsWith('/version.json')) return;
  if (request.mode === 'navigate') {
    const index = new URL('./index.html', self.registration.scope).href;
    event.respondWith(caches.match(index).then((r) => r || fetch(request)));
    return;
  }
  event.respondWith(caches.match(request, { ignoreSearch: true }).then((r) => r || fetch(request)));
});
`;
}

// --- Repair for an earlier bug ------------------------------------------------------------------

/**
 * Entry scripts of earlier published versions. Before the install check above existed, an update
 * could save an older start page next to the new files; such a phone asks for one of these
 * (long gone) scripts and shows a blank screen. Each name now serves `repairScript()`.
 * When publishing a version, nothing needs to be added here (the install check prevents it).
 */
export const RETIRED_ENTRIES = ['index-DgopBh4z.js', 'index-DJ8Qr4z8.js', 'index-DauCr6ql.js', 'index-UXZFjEUX.js'];

/**
 * Forgets the broken offline copy (never the data — that lives in IndexedDB) and opens the
 * current version from the server. Gives up after 3 tries in a row with a message.
 */
export function repairScript(): string {
  return `/* Repair: a broken offline copy of the app (see build/pwa.ts). Data is not touched. */
(async () => {
  const tries = Number(sessionStorage.getItem('gym-app-repair') || 0);
  if (tries >= 3) {
    sessionStorage.removeItem('gym-app-repair');
    document.body.textContent = 'Nie udało się odświeżyć aplikacji. Zamknij ją i otwórz ponownie za kilka minut (z internetem). Twoje dane są bezpieczne.';
    return;
  }
  sessionStorage.setItem('gym-app-repair', String(tries + 1));
  try {
    // Only this app's worker — other apps may live on the same address (e.g. other GitHub Pages).
    const scope = new URL('./', document.baseURI).href;
    const registrations = navigator.serviceWorker ? await navigator.serviceWorker.getRegistrations() : [];
    await Promise.all(registrations.filter((r) => r.scope === scope).map((r) => r.unregister()));
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('gym-app-')).map((k) => caches.delete(k)));
  } catch (e) {
    /* nothing more to clean */
  }
  location.replace(new URL('./?odswiezone=' + Date.now(), document.baseURI).href);
})();
`;
}

// --- Vite plugin -----------------------------------------------------------------------------

export function pwa(): Plugin {
  const icons = new Map(Object.entries(ICON_SIZES).map(([name, size]) => [name, () => encodePng(size, drawIcon(size))]));
  return {
    name: 'pwa',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icon-180.png' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'icon', type: 'image/png', href: './icon-192.png' }, injectTo: 'head' },
      ],
    },
    // Development: serve the icons and manifest from memory (no service worker in dev).
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = (req.url ?? '').split('?')[0]!.replace(/^\//, '');
        const icon = icons.get(name);
        if (icon) {
          res.setHeader('Content-Type', 'image/png');
          res.end(icon());
        } else if (name === 'manifest.webmanifest') {
          res.setHeader('Content-Type', 'application/manifest+json');
          res.end(manifest());
        } else if (name === 'version.json') {
          res.setHeader('Content-Type', 'application/json');
          res.end(versionJson());
        } else next();
      });
    },
    generateBundle(_options, bundle) {
      for (const [name, make] of icons) this.emitFile({ type: 'asset', fileName: name, source: make() });
      for (const name of RETIRED_ENTRIES) {
        const fileName = `assets/${name}`;
        if (fileName in bundle) this.error(`${fileName} is a file of this version, not a retired one`);
        this.emitFile({ type: 'asset', fileName, source: repairScript() });
      }
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest() });
      this.emitFile({ type: 'asset', fileName: 'version.json', source: versionJson() });
    },
    // After everything (incl. index.html) is written: list it all in the service worker.
    writeBundle(options, bundle) {
      // Everything is precached except version.json (always fetched fresh) and the repair scripts.
      const retired = new Set(RETIRED_ENTRIES.map((n) => `assets/${n}`));
      const files = Object.keys(bundle)
        .filter((f) => f !== 'version.json' && !retired.has(f))
        .sort();
      const hash = createHash('sha256');
      for (const name of files) {
        const item = bundle[name]!;
        hash.update(name);
        hash.update(item.type === 'chunk' ? item.code : item.source);
      }
      writeFileSync(join(options.dir!, 'sw.js'), serviceWorker(files, hash.digest('hex').slice(0, 12)));
    },
  };
}
