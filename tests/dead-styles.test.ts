import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Lives in tests/ (not src/) because it reads files with node:fs, which the app's TypeScript setup does not include.
// Design-system pass step 7 (Dec 5): style rules for parts the app no longer draws were removed (about 520 lines, no
// visible change). These class names are not rendered by any code, so a rule that needs one never applies. If a feature
// brings one of them back, delete its name here in the same change.
const dead = [
  'brandword',
  'cardopts',
  'cfbtns',
  'cless',
  'cmdrhint',
  'colltitle',
  'contract-btn',
  'cown',
  'ctag',
  'ctools',
  'curve-wrap',
  'custom-color-label',
  'dacts2',
  'decktagpills',
  'discohero',
  'dpanel-notes',
  'drecord',
  'drop-over',
  'dtitle',
  'dwarn',
  'fcube-dots',
  'fmeters-mini',
  'fpanel-toggle',
  'fpanes-buy',
  'misstape',
  'next-tips',
  'ob-seg',
  'os-arch-ctl',
  'os-arch-strip',
  'os-archive-sub',
  'os-coll-toggle',
  'os-onebar-wrap',
  'os-spotlight-card',
  'os-spotlight-row',
  'os-tf-card',
  'os-tf-info',
  'os-tf-meta',
  'os-tf-name',
  'os-tf-row',
  'os-tools-meta-rows',
  'os-topfit',
  'owncnt',
  'panel-toggle',
  'pickgrid',
  'sheet-open',
  'shortbtn',
  'shortin-btn',
  'shortwrap',
  'sync-main',
  'tagpill',
  'tools1',
  'twdots',
  'u-dia',
  'u-seg',
  'yc-more',
  'zmana',
  'zprice',
];

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const files = walk('src');
const code = files.filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts')).map((f) => readFileSync(f, 'utf8')).join('\n');
// Only whole selectors count: a dead name inside :is()/:not()/:has() is left alone (removing it there can change
// which rule wins), so blank out everything in brackets and comments before looking.
const topLevel = (css: string) => {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  let out = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++;
    out += depth ? ' ' : ch;
    if (ch === ')' || ch === ']') depth--;
  }
  return out;
};
const sheets = files.filter((f) => f.endsWith('.css') && !f.endsWith('.module.css')).map((f) => [f, topLevel(readFileSync(f, 'utf8'))] as const);

describe('no style rules for parts the app never draws', () => {
  it.each(dead)('.%s is not rendered and no stylesheet selects it', (c) => {
    expect(code.includes(c), `${c} is used in code again: take it off this list`).toBe(false);
    const re = new RegExp(`\\.${c.replace(/-/g, '\\-')}(?![\\w-])`);
    expect(sheets.filter(([, css]) => re.test(css)).map(([f]) => f)).toEqual([]);
  });
});
