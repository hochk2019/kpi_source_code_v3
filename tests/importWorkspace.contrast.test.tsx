import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, '../src/App.css'), 'utf8');

const NEW_TOKENS = [
  'ds-success-text',
  'ds-success-soft',
  'ds-warning-text',
  'ds-warning-soft',
  'ds-info-soft',
  'ds-destructive-soft',
];

type Rgb = [number, number, number];

function block(selector: ':root' | '.dark'): string {
  const start = css.search(new RegExp(`^\\s*${selector.replace('.', '\\.')}\\s*\\{`, 'm'));
  expect(start).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', start);
  const end = css.indexOf('\n}', open);
  return css.slice(open, end);
}

function tokenValue(scope: string, name: string): string {
  const m = scope.match(new RegExp(`--${name}:\\s*([^;]+);`));
  expect(m, `thiếu --${name}`).not.toBeNull();
  return m![1].trim();
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

function oklabToRgb(L: number, a: number, b: number): Rgb {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [r, g, bl].map((v) => clamp01(toSrgb(clamp01(v))) * 255) as Rgb;
}

function rgbToOklab([r, g, b]: Rgb): [number, number, number] {
  const [lr, lg, lb] = [r, g, b].map((v) => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Phân giải giá trị token (hex, oklch, var(), color-mix) thành sRGB 0-255. */
function resolveColor(value: string, scope: string): Rgb {
  const v = value.trim();
  const varRef = v.match(/^var\(--([\w-]+)\)$/);
  if (varRef) return resolveColor(tokenValue(scope, varRef[1]), scope);
  const hex = v.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const ok = v.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/);
  if (ok) {
    const [L, C, H] = [Number(ok[1]), Number(ok[2]), (Number(ok[3]) * Math.PI) / 180];
    return oklabToRgb(L, C * Math.cos(H), C * Math.sin(H));
  }
  const mix = v.match(/^color-mix\(in oklch,\s*(.+?)\s+(\d+)%,\s*(.+)\)$/);
  if (mix) {
    const t = Number(mix[2]) / 100;
    const A = rgbToOklab(resolveColor(mix[1], scope));
    const B = rgbToOklab(resolveColor(mix[3], scope));
    // Xấp xỉ: trộn trong OKLab (khác oklch ở hue trung gian, sai số không đổi kết luận tương phản).
    return oklabToRgb(
      A[0] * t + B[0] * (1 - t),
      A[1] * t + B[1] * (1 - t),
      A[2] * t + B[2] * (1 - t),
    );
  }
  throw new Error(`Không phân giải được màu: ${value}`);
}

function luminance([r, g, b]: Rgb): number {
  const [R, G, B] = [r, g, b].map((c) => toLinear(c / 255));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const color = (scope: string, name: string) => resolveColor(tokenValue(scope, name), scope);

describe('token màu trạng thái import (ĐC-04)', () => {
  it('có đủ 6 token ở cả :root và .dark', () => {
    for (const scope of [':root', '.dark'] as const) {
      const b = block(scope);
      for (const t of NEW_TOKENS) expect(b, `${scope} thiếu --${t}`).toMatch(new RegExp(`--${t}:`));
    }
  });

  it('có đủ 6 dòng --color-* trong @theme inline', () => {
    const start = css.indexOf('@theme inline');
    const theme = css.slice(start, css.indexOf('\n}', start));
    for (const t of NEW_TOKENS) {
      expect(theme).toContain(`--color-${t}: var(--${t});`);
    }
  });

  it('giữ nguyên token cũ', () => {
    expect(block(':root')).toContain('--ds-success: #1f8a4c;');
    expect(block(':root')).toContain('--ds-warning: #c27a00;');
    expect(block(':root')).toContain('--ds-info: #0b6591;');
  });

  it('bộ chuyển oklch khớp giá trị hex trong design', () => {
    const root = block(':root');
    // Giá trị oklch (Tailwind v4) nằm hơi ngoài gamut sRGB; sau khi cắt gamut lệch ~10/kênh so với hex Tailwind v3.
    const near = (a: Rgb, b: Rgb) => a.every((v, i) => Math.abs(v - b[i]) <= 10);
    expect(near(color(root, 'ds-success-text'), [23, 112, 59])).toBe(true); // #17703b
    expect(near(color(root, 'ds-warning-text'), [154, 91, 0])).toBe(true); // #9a5b00
  });

  describe('chế độ sáng', () => {
    const root = block(':root');
    const white = color(root, 'ds-surface-card');
    const pairs: Array<[string, string, string]> = [
      ['ds-success-text', 'trên nền thẻ', 'ds-surface-card'],
      ['ds-success-text', 'trên success-soft', 'ds-success-soft'],
      ['ds-warning-text', 'trên nền thẻ', 'ds-surface-card'],
      ['ds-warning-text', 'trên warning-soft', 'ds-warning-soft'],
      ['ds-info', 'trên nền thẻ', 'ds-surface-card'],
      ['ds-info', 'trên info-soft', 'ds-info-soft'],
      ['ds-destructive', 'trên nền thẻ', 'ds-surface-card'],
      ['ds-destructive', 'trên destructive-soft', 'ds-destructive-soft'],
      ['ds-text-primary', 'trên nền thẻ', 'ds-surface-card'],
      ['ds-text-secondary', 'trên nền thẻ', 'ds-surface-card'],
      ['ds-text-secondary', 'trên surface-muted', 'ds-surface-muted'],
      ['ds-text-muted', 'trên nền thẻ', 'ds-surface-card'],
      ['ds-accent-strong', 'trên nền thẻ', 'ds-surface-card'],
    ];
    it.each(pairs)('%s %s đạt ≥ 4.5:1', (fg, _label, bg) => {
      expect(white.every((c) => Math.abs(c - 255) < 0.01)).toBe(true);
      expect(contrast(color(root, fg), color(root, bg))).toBeGreaterThanOrEqual(4.5);
    });

    it('token cũ success/warning không đạt 4.5:1 (lý do thêm token mới)', () => {
      expect(contrast(color(root, 'ds-success'), white)).toBeLessThan(4.5);
      expect(contrast(color(root, 'ds-warning'), white)).toBeLessThan(4.5);
    });
  });

  describe('chế độ tối', () => {
    const dark = block('.dark');
    const pairs: Array<[string, string]> = [
      ['ds-success-text', 'ds-success-soft'],
      ['ds-warning-text', 'ds-warning-soft'],
      ['ds-info', 'ds-info-soft'],
      ['ds-destructive', 'ds-destructive-soft'],
      ['ds-success-text', 'ds-surface-card'],
      ['ds-warning-text', 'ds-surface-card'],
    ];
    it.each(pairs)('%s trên %s đạt ≥ 4.5:1', (fg, bg) => {
      expect(contrast(color(dark, fg), color(dark, bg))).toBeGreaterThanOrEqual(4.5);
    });
  });
});
