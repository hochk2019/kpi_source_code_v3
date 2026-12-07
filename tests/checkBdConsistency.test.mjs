import { describe, it, expect } from 'vitest';
import { parseActiveBead } from '../scripts/check-bd-consistency.mjs';

describe('parseActiveBead', () => {
  it('bo qua dong Bead trong cac section lich su (Previous Active Slice)', () => {
    const content = [
      '## Active Slice',
      '',
      '-- Bead: (khong co)',
      '-- Status: cho Lan chon',
      '',
      '## Previous Active Slice (cu)',
      '',
      '-- Bead: cng-old1 something',
      '',
    ].join('\n');
    expect(parseActiveBead(content)).toBe('');
  });

  it('bat bead that trong phan Active Slice', () => {
    const content = '## Active Slice\n\n-- Bead: cng-abc1 dang lam\n\n## Previous\n\n-- Bead: cng-old1\n';
    expect(parseActiveBead(content)).toBe('cng-abc1');
  });
});
