import { describe, expect, it } from 'vitest';
import { applyBrandTokens } from '../src/designSystem/brandTokens.js';

describe('brandTokens — không còn bảng màu đè lên màu hệ thống', () => {
  it('gỡ thuộc tính inline cũ và không ghi màu nhấn mới', () => {
    const removed = [];
    const root = {
      style: {
        setProperty: () => {
          throw new Error('không được ghi đè token');
        },
        removeProperty: (name) => {
          removed.push(name);
        },
      },
      dataset: { brand: 'golden' },
    };

    applyBrandTokens('ocean', 'dark', root);

    expect(removed).toContain('--ds-accent');
    expect(removed).toContain('--brand-500');
    expect(root.dataset.brand).toBeUndefined();
  });
});
