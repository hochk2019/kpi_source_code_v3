import { describe, expect, it } from 'vitest';

import { buildReportingDeclarationReadRange } from '../packages/domain/src/reportingLegacyMath.js';

describe('buildReportingDeclarationReadRange (perf cng-86k7)', () => {
  it('trả null khi thiếu kỳ', () => {
    expect(buildReportingDeclarationReadRange('2026-11-01', '')).toBeNull();
    expect(buildReportingDeclarationReadRange('', '2026-11-30')).toBeNull();
  });

  it('kỳ 11/2026: đọc từ đầu kỳ trước và 6 tháng xu hướng + YoY', () => {
    expect(buildReportingDeclarationReadRange('2026-11-01', '2026-11-30')).toEqual({
      from: '2025-06-01',
      to: '2026-11-30',
    });
  });

  it('kỳ lệch tháng 15/10 → 14/11', () => {
    expect(buildReportingDeclarationReadRange('2026-10-15', '2026-11-14')).toEqual({
      from: '2025-06-01',
      to: '2026-11-14',
    });
  });
});