import { describe, expect, it } from 'vitest';
import { applyBrandTokens } from '../src/designSystem/brandTokens.js';

// Hồi quy bug card trắng trong theme tương phản cao (Lan báo 29/11):
// accent-soft/accent-muted là NỀN của surface được chọn trong theme TỐI,
// nên tuyệt đối không được pha với trắng — pha trắng sinh nền gần như trắng tinh
// trên nền tối (rgb(254,250,235)) làm chữ không đọc được.
function captureBrandTokens(brand, theme) {
  const props = {};
  const root = {
    style: { setProperty: (k, v) => { props[k] = v; } },
    dataset: {},
  };
  applyBrandTokens(brand, theme, root);
  return props;
}

const BRANDS = ['golden', 'ocean', 'forest'];
const DARK_LIKE_THEMES = ['dark', 'high-contrast'];

describe('brandTokens — nền accent trong theme tối phải tối', () => {
  for (const brand of BRANDS) {
    for (const theme of DARK_LIKE_THEMES) {
      it(`${brand}/${theme}: accent-soft và accent-muted không pha với trắng`, () => {
        const props = captureBrandTokens(brand, theme);
        for (const key of ['--ds-accent-soft', '--ds-accent-muted']) {
          const value = props[key] ?? '';
          expect(value, `${key} = ${value}`).not.toMatch(/white|#fff/i);
        }
      });

      it(`${brand}/${theme}: accent-soft pha trong suốt để nền tối xuyên qua`, () => {
        const props = captureBrandTokens(brand, theme);
        expect(props['--ds-accent-soft']).toContain('transparent');
      });
    }
  }

  it('light theme vẫn dùng brand-100 (nền sáng nhạt) — không bị ảnh hưởng', () => {
    const props = captureBrandTokens('golden', 'light');
    expect(props['--ds-accent-soft']).toBe('var(--brand-100)');
  });
});

// cng-ksb7: chu trang tren nen amber-500 chi dat 2.15:1 — khong doc duoc.
// onAccent cua moi brand phai dat tuong phan >= 4.5:1 voi palette[500],
// va light theme phai noi --ds-on-accent theo brand thay vi tinh #ffffff.
function hexToLuminance(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrastRatio(hexA, hexB) {
  const la = hexToLuminance(hexA);
  const lb = hexToLuminance(hexB);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

describe('brandTokens — onAccent tuong phan voi nen accent (cng-ksb7)', () => {
  it('light theme noi --ds-on-accent theo brand-on-500', () => {
    const props = captureBrandTokens('golden', 'light');
    expect(props['--ds-on-accent']).toBe('var(--brand-on-500)');
  });

  for (const brand of BRANDS) {
    it(brand + ': onAccent dat tuong phan >= 4.5:1 tren nen brand-500', () => {
      const props = captureBrandTokens(brand, 'light');
      const ratio = contrastRatio(props['--brand-on-500'], props['--brand-500']);
      expect(ratio, 'contrast ' + props['--brand-on-500'] + ' tren ' + props['--brand-500'] + ' = ' + ratio.toFixed(2)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
