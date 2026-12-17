import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';

const root = resolve(__dirname, '..');
const css = readFileSync(resolve(root, 'src/App.css'), 'utf8');

const WRONG_NAMES = [
  'text',
  'muted',
  'border',
  'surface',
  'hover',
  'surface-hover',
  'accent-text',
  'accent-border',
  'accent-surface',
  'danger',
  'danger-soft',
  'danger-text',
  'focus',
  'primary',
];
const PREFIXES = ['bg', 'text', 'border', 'outline', 'accent', 'ring', 'fill', 'stroke'];
const WRONG_RE = new RegExp(
  `(?<![\\w-])(?:${PREFIXES.join('|')})-ds-(?:${WRONG_NAMES.join('|')})(?![\\w-])`,
  'g',
);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(js|jsx|ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

function themeBlock() {
  const start = css.search(/^\s*@theme inline\s*\{/m);
  expect(start).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  return css.slice(open, css.indexOf('\n}', open));
}

describe('App.css + components — lớp ds-* đơn giản (cng-8shb)', () => {
  it('khai báo --shadow-ds-soft và --shadow-ds-strong trong @theme inline', () => {
    const theme = themeBlock();
    expect(theme).toContain('--shadow-ds-soft: var(--ds-shadow-soft);');
    expect(theme).toContain('--shadow-ds-strong: var(--ds-shadow-strong);');
  });

  it('src/components không còn lớp ds-* sai tên (không có token trong @theme)', () => {
    const offenders = [];
    for (const file of walk(resolve(root, 'src/components'))) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        for (const m of line.matchAll(WRONG_RE)) {
          offenders.push(`${relative(root, file)}:${i + 1} ${m[0]}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
