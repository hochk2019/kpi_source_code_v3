import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../src/App.css'), 'utf8');

const DESTRUCTIVE_TOKENS = [
  'ds-destructive-text',
  'ds-destructive-surface',
  'ds-destructive-border',
];

function extractBlock(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = css.search(new RegExp(`^\\s*${escaped}\\s*\\{`, 'm'));
  expect(start, `khong tim thay khoi ${selector}`).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  const end = css.indexOf('\n}', open);
  return css.slice(open, end);
}

function tokenValue(scope, name) {
  const m = scope.match(new RegExp(`--${name}:\\s*([^;]+);`));
  expect(m, `thieu --${name}`).not.toBeNull();
  return m[1].trim();
}

function resolveHex(value, scope) {
  const v = value.trim();
  const ref = v.match(/^var\(--([\w-]+)\)$/);
  if (ref) return resolveHex(tokenValue(scope, ref[1]), scope);
  expect(v, `gia tri khong phai hex: ${v}`).toMatch(/^#[0-9a-f]{6}$/i);
  return v;
}

function relativeLuminance(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(hexA, hexB) {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

describe('App.css — token destructive (cng-844i)', () => {
  it('khai báo đủ 3 biến --color-ds-destructive-* trong @theme inline', () => {
    const theme = extractBlock('@theme inline');
    for (const token of DESTRUCTIVE_TOKENS) {
      expect(theme).toContain(`--color-${token}: var(--${token});`);
    }
  });

  it('khai báo đủ 3 token --ds-destructive-* trong theme sáng (:root)', () => {
    const root = extractBlock(':root');
    for (const token of DESTRUCTIVE_TOKENS) {
      expect(root, `:root thiếu --${token}`).toMatch(new RegExp(`--${token}:\\s*[^;]+;`));
    }
  });

  it('khai báo đủ 3 token --ds-destructive-* trong theme tối (.dark)', () => {
    const dark = extractBlock('.dark');
    for (const token of DESTRUCTIVE_TOKENS) {
      expect(dark, `.dark thiếu --${token}`).toMatch(new RegExp(`--${token}:\\s*[^;]+;`));
    }
  });

  it('độ tương phản WCAG của --ds-destructive-text đạt ≥ 4.5:1 ở cả sáng và tối', () => {
    for (const selector of [':root', '.dark']) {
      const scope = extractBlock(selector);
      const fg = resolveHex(tokenValue(scope, 'ds-destructive-text'), scope);
      for (const bgToken of ['ds-surface-base', 'ds-surface-card', 'ds-destructive-soft', 'ds-destructive-surface']) {
        const bg = resolveHex(tokenValue(scope, bgToken), scope);
        const ratio = contrastRatio(fg, bg);
        expect(ratio, `${selector}: ${fg} trên ${bgToken} (${bg}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
