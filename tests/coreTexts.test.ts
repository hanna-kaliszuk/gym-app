import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'vite';
import { describe, expect, it } from 'vitest';

/*
 * No text for the user is written straight in the code of the core: all of them are in src/core/texts.
 * English texts of technical errors may stay in the code: the user never sees them (see errorText).
 */
const core = resolve(dirname(fileURLToPath(import.meta.url)), '../src/core');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

const SKIPPED = [
  'changelog.ts', // in English on purpose
];

type Node = { type: string; start: number; [key: string]: unknown };
const isNode = (x: unknown): x is Node => typeof x === 'object' && x !== null && typeof (x as Node).type === 'string';

/** Calls `found` with every piece of text in the code, and with whether it is the message of an error for the user. */
function texts(x: unknown, found: (text: string, forUser: boolean) => void, forUser = false): void {
  if (Array.isArray(x)) return x.forEach((y) => texts(y, found, forUser));
  if (!isNode(x) || x.type === 'ImportDeclaration') return;
  if (x.type === 'Literal' && typeof x.value === 'string') return found(x.value, forUser);
  if (x.type === 'TemplateElement') return found((x.value as { raw: string }).raw, forUser);
  const callee = x.callee as Node | undefined;
  const ofUser = x.type === 'NewExpression' && /^(User|Backup)Error$/.test(String(callee?.name));
  for (const [key, value] of Object.entries(x)) {
    const message = x.type === 'Property' && key === 'value' && /^(message|error)$/.test(String((x.key as Node).name));
    texts(value, found, (ofUser && key === 'arguments') || message);
  }
}

describe('texts of the core', () => {
  it('are only in src/core/texts', () => {
    const bad: string[] = [];
    for (const file of files(core)) {
      const name = relative(core, file);
      if (!name.endsWith('.ts') || name.startsWith('texts/') || SKIPPED.includes(name)) continue;
      texts(parseAst(readFileSync(file, 'utf8'), { lang: 'ts' }).body, (text, forUser) => {
        if (/[ąćęłńóśźż„]/i.test(text) || (forUser && /\p{L}/u.test(text))) bad.push(`${name}: ${text}`);
      });
    }
    expect(bad).toEqual([]);
  });
});
