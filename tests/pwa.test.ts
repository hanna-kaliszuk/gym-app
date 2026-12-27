import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { drawIcon, encodePng, ICON_SIZES, manifest, serviceWorker } from '../build/pwa';

describe('app icon (drawn in code, no image files in the repo)', () => {
  it('is a valid opaque RGBA PNG of the right size', () => {
    const png = Buffer.from(encodePng(180, drawIcon(180)));
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(png.readUInt32BE(16)).toBe(180);
    expect(png.readUInt32BE(20)).toBe(180);
    expect(png[24]).toBe(8); // bit depth
    expect(png[25]).toBe(6); // RGBA

    // Decode the pixels back: corner = background, centre = bar, plate area = accent.
    const idatLen = png.readUInt32BE(33);
    expect(png.subarray(37, 41).toString('ascii')).toBe('IDAT');
    const raw = inflateSync(png.subarray(41, 41 + idatLen));
    const pixel = (x: number, y: number) => [...raw.subarray(y * (180 * 4 + 1) + 1 + x * 4, y * (180 * 4 + 1) + 1 + x * 4 + 4)];
    expect(pixel(2, 2)).toEqual([0x1f, 0x17, 0x13, 255]);
    expect(pixel(90, 90)).toEqual([0xf2, 0xe7, 0xd8, 255]);
    expect(pixel(58, 70)).toEqual([0xdb, 0x5e, 0x1c, 255]);
    expect(png.subarray(png.length - 8, png.length - 4).toString('ascii')).toBe('IEND');
  });

  it('is deterministic (the publish scan relies on that)', () => {
    for (const size of Object.values(ICON_SIZES)) {
      expect(Buffer.from(encodePng(size, drawIcon(size))).equals(Buffer.from(encodePng(size, drawIcon(size))))).toBe(true);
    }
  });
});

describe('manifest and service worker', () => {
  it('manifest: standalone, relative paths (works under /<repo>/ on GitHub Pages)', () => {
    const m = JSON.parse(manifest());
    expect(m).toMatchObject({ display: 'standalone', start_url: './', scope: './', lang: 'pl' });
    expect(m.icons.map((i: { src: string }) => i.src)).toEqual(['./icon-192.png', './icon-512.png', './icon-512.png']);
  });

  it('service worker precaches every built file and only serves its own origin', () => {
    const sw = serviceWorker(['assets/a.js', 'index.html'], 'abc123');
    expect(sw).toContain("const CACHE = 'gym-app-abc123';");
    expect(sw).toContain('["./","./assets/a.js","./index.html"]');
    expect(sw).toContain('self.location.origin');
    expect(sw).not.toMatch(/https?:\/\//);
    expect(sw).toContain("event.data === 'skip-waiting'"); // updates only on the user's tap
    expect(sw).not.toMatch(/^\s*self\.skipWaiting\(\)/m);
  });
});

describe('version info ("Sprawdź aktualizacje")', async () => {
  const { versionJson } = await import('../build/pwa');
  const { CHANGELOG, CURRENT, changesSince } = await import('../src/core/changelog');

  it('version.json = newest changelog entry; never precached, always from the network', () => {
    const v = JSON.parse(versionJson());
    expect(v.version).toBe(CURRENT.version);
    expect(v.changelog[0]).toEqual(CHANGELOG[0]);
    const sw = serviceWorker(['index.html'], 'x');
    expect(sw).not.toContain('"./version.json"');
    expect(sw).toContain("url.pathname.endsWith('/version.json')) return;");
  });

  it('changelog: unique, newest first, non-empty', () => {
    const versions = CHANGELOG.map((r) => r.version);
    expect(new Set(versions).size).toBe(versions.length);
    // By number: the 10th release of a day comes after the 9th.
    const byNumber = (a: string, b: string) => b.localeCompare(a, 'en', { numeric: true });
    expect([...versions].sort(byNumber)).toEqual(versions);
    for (const r of CHANGELOG) {
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.changes.length).toBeGreaterThan(0);
    }
  });

  it('changesSince: only what is newer than the installed version', () => {
    const remote = [
      { version: 'c', date: '2027-01-03', changes: ['3'] },
      { version: 'b', date: '2027-01-02', changes: ['2'] },
      { version: 'a', date: '2027-01-01', changes: ['1'] },
    ];
    expect(changesSince(remote, 'a').map((r) => r.version)).toEqual(['c', 'b']);
    expect(changesSince(remote, 'c')).toEqual([]);
    expect(changesSince(remote, 'unknown')).toHaveLength(3);
  });
});

describe('safe updates (blank screen after an update — fixed)', async () => {
  const { RETIRED_ENTRIES, repairScript } = await import('../build/pwa');

  it('the worker saves a version only straight from the server and only if its start page matches', () => {
    const sw = serviceWorker(['index.html', 'assets/a.js'], 'x');
    expect(sw).toContain("fetch(file, { cache: 'reload' })");
    expect(sw).toContain("belongs to another version");
    expect(sw).not.toContain('addAll'); // the old, unchecked way
  });

  it('repair script: forgets only the offline copy (never the data), talks to nothing else', () => {
    const js = repairScript();
    expect(js).toContain('unregister()');
    expect(js).toContain('.filter((r) => r.scope === scope)'); // never other apps on the same address
    expect(js).toContain("k.startsWith('gym-app-')");
    expect(js).not.toMatch(/indexedDB|localStorage|https?:\/\//);
    expect(js).toContain('sessionStorage'); // gives up after 3 tries instead of looping
    expect(new Set(RETIRED_ENTRIES).size).toBe(RETIRED_ENTRIES.length);
    for (const n of RETIRED_ENTRIES) expect(n).toMatch(/^index-[\w-]+\.js$/);
  });
});
