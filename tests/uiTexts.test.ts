import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'vite';
import { describe, expect, it } from 'vitest';
import { en } from '../src/ui/texts/en';
import { pl } from '../src/ui/texts/pl';

/* No text is written straight in a screen: all of them are in src/ui/texts. */
const ui = resolve(dirname(fileURLToPath(import.meta.url)), '../src/ui');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

/** Attributes the user sees or hears: any letter in them is a text. */
const SHOWN = /^(label|title|name|text|note|unit|placeholder|alt|hint|lost|sentence|legend|confirm|back|aria-(label|valuetext|description|roledescription))$|Label$/;
/** Attributes with names for the code and the styles. */
const TECHNICAL = new Set(['className', 'id', 'type', 'role', 'style', 'd', 'viewBox', 'filter', 'transform', 'href', 'aria-describedby', 'aria-labelledby', 'aria-controls']);

/** Names of styles that are a few words. */
const STYLES = new Set(['raised mid', 'raised narrow']);

type Node = { type: string; [key: string]: unknown };
const isNode = (x: unknown): x is Node => typeof x === 'object' && x !== null && typeof (x as Node).type === 'string';
const letters = (s: string) => /\p{L}/u.test(s);
/** Polish letters, a word with a capital, or a few words: a text, not a name used by the code. */
const reads = (s: string) => /[ąćęłńóśźż„]/i.test(s) || /^\p{Lu}\p{Ll}+/u.test(s) || /\p{L}{2,}[ \u00a0]\p{L}{2,}/u.test(s);

function texts(x: unknown, found: (text: string) => void, shown = false): void {
  if (Array.isArray(x)) return x.forEach((y) => texts(y, found, shown));
  if (!isNode(x) || x.type === 'ImportDeclaration' || x.type.startsWith('TSType') || x.type === 'TSLiteralType') return;
  if (x.type === 'JSXText') return letters(x.value as string) ? found((x.value as string).trim()) : undefined;
  if (x.type === 'JSXAttribute') {
    const name = String((x.name as Node).name);
    return TECHNICAL.has(name) ? undefined : texts(x.value, found, SHOWN.test(name));
  }
  // `e.key === 'Enter'` compares, it shows nothing.
  if (x.type === 'BinaryExpression' && /^[!=]==?$/.test(String(x.operator))) return;
  if (x.type === 'Literal' && typeof x.value === 'string') return (shown ? letters : reads)(x.value) && !STYLES.has(x.value) ? found(x.value) : undefined;
  if (x.type === 'TemplateElement') {
    const { raw } = x.value as { raw: string };
    return reads(raw) ? found(raw) : undefined;
  }
  for (const [key, value] of Object.entries(x)) {
    // What is inside a call or an index is not itself shown.
    texts(value, found, shown && x.type !== 'CallExpression' && x.type !== 'MemberExpression' && key !== 'test');
  }
}

describe('texts of the screens', () => {
  it('are only in src/ui/texts', () => {
    const bad: string[] = [];
    for (const file of files(ui)) {
      const name = relative(ui, file);
      if (!/\.tsx?$/.test(name) || name.startsWith('texts/')) continue;
      const found = (text: string) => bad.push(`${name}: ${text}`);
      texts(parseAst(readFileSync(file, 'utf8'), { lang: name.endsWith('x') ? 'tsx' : 'ts' }).body, found);
    }
    expect(bad).toEqual([]);
  });

  it('are in English too: none is left in Polish', () => {
    const SAME = ['kg', 'KG', 'min', 's', 'OK', '+10 s', 'L', 'Plan', 'Start', 'Streak'];
    const plain = (x: unknown, at = ''): [string, string][] =>
      typeof x === 'string' ? [[at, x]] : typeof x === 'object' && x !== null ? Object.entries(x).flatMap(([k, v]) => plain(v, `${at}.${k}`)) : [];
    const polish = new Map(plain(pl));
    expect(plain(en).filter(([at, text]) => text === polish.get(at) && !SAME.includes(text))).toEqual([]);
    const code = readFileSync(join(ui, 'texts/en.tsx'), 'utf8');
    expect(code.match(/[^\n]*[ąćęłńóśźż„][^\n]*/gi)).toBeNull();
  });
});
