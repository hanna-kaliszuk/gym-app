import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * The split between the look (src/ui) and the logic (src/core) — see docs/architecture.md.
 * The UI may change freely as long as it only uses the core through src/core/index.ts.
 */
const src = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
const imports = (file: string) =>
  [
    ...readFileSync(file, 'utf8').matchAll(
      /(?:^|\n)\s*(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g,
    ),
  ].map((m) => (m[1] ?? m[2] ?? m[3])!);
const code = (f: string) => /\.(ts|tsx)$/.test(f);
const coreIndex = join(src, 'core/index.ts');
const rel = (f: string) => relative(src, f);

describe('architecture: UI and core are separate', () => {
  const ui = files(join(src, 'ui')).filter(code);
  const core = files(join(src, 'core')).filter(code);

  it('finds the files', () => {
    expect(ui.length).toBeGreaterThan(15);
    expect(core.length).toBeGreaterThan(15);
  });

  it('the UI uses the core only through src/core/index.ts, and never the database directly', () => {
    const bad: string[] = [];
    for (const f of ui) {
      for (const spec of imports(f)) {
        if (spec.startsWith('.')) {
          const target = resolve(dirname(f), spec);
          const inUi = target.startsWith(join(src, 'ui'));
          const isCoreIndex = target === join(src, 'core') || `${target}.ts` === coreIndex || target === coreIndex;
          if (!inUi && !isCoreIndex) bad.push(`${rel(f)} → ${spec}`);
        } else if (!/^react(-dom)?(\/|$)/.test(spec)) {
          bad.push(`${rel(f)} → ${spec} (packages belong in the core)`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the core knows nothing about the UI: no screens, components, styles or JSX', () => {
    const bad: string[] = [];
    for (const f of core) {
      if (f.endsWith('.tsx')) bad.push(`${rel(f)} (JSX belongs in the UI)`);
      for (const spec of imports(f)) {
        if (spec.startsWith('.') && !resolve(dirname(f), spec).startsWith(join(src, 'core'))) bad.push(`${rel(f)} → ${spec}`);
        if (/\.css$/.test(spec) || spec === 'react-dom' || spec.startsWith('react-dom/')) bad.push(`${rel(f)} → ${spec}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('the UI never shows the text of any error, only what errorText says', () => {
    expect(ui.filter((f) => /instanceof Error\b/.test(readFileSync(f, 'utf8'))).map(rel)).toEqual([]);
  });

  it('only the entry file (src/main.tsx) connects the two', () => {
    const top = readdirSync(src, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
    expect(top).toEqual(['main.tsx']);
    expect(imports(join(src, 'main.tsx')).sort()).toEqual(['./core', './ui/App', './ui/styles/theme.css', 'react', 'react-dom/client']);
  });
});
