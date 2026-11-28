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
