import { describe, expect, it, vi } from 'vitest';
import { classifyLink, reviewPartnerLinks, savePartnerNames } from '../../server-v4/src/modules/mst-roles/partnerLinks.js';
import { allMigrations } from '../../server-v4/src/migration/files/index.js';
import { readPartnerInsights, readAgencyVolumes } from '../../server-v4/src/modules/mst-roles/partnerInsights.js';

describe('Một hồ sơ theo MST', () => {
  it('đếm theo quyết định trên từng tờ và giữ kín số liệu phiếu với người thiếu quyền', async () => {
    const statements: string[] = [];
    const db = { query: vi.fn(async (sql: string) => {
      statements.push(sql);
      if (sql.includes('FROM mst_commercial_roles')) return { rows: [] };
      if (sql.includes('AS "agencyId"')) return { rows: [{ agencyId: 'a' }] };
      if (sql.includes('kpi_adjustments')) return { rows: [{ count: 2, points: 3 }] };
      if (sql.includes('GROUP BY payer')) return { rows: [{ payer: '9876543210', n: 5 }] };
      return { rows: [{ d90: 5, machines: [] }] };
    }) } as never;
    expect(await readAgencyVolumes(db)).toEqual({ '9876543210': 5 });
    expect(statements[0]).toContain("payer_decision->>'state'='agency'");
    expect(statements[0]).toContain('payerLegacyKey');
    expect(statements[0]).toContain('deleted_at IS NULL');
    expect(await readPartnerInsights(db, {}, '9876543210')).toMatchObject({ slips: null, d90: 5, agency: true });
    expect(statements.some(s => s.includes('kpi_adjustments'))).toBe(false);
    expect(await readPartnerInsights(db, { adjustApprove: true }, '9876543210')).toMatchObject({ slips: { count: 2, points: 3 } });
    expect(statements.at(-1)).toContain("deleted_at IS NULL AND status='approved'");
  });
  it('chỉ thêm bảng và khung nhìn, giữ dữ liệu lịch sử', () => {
    const sql = allMigrations.find(m => m.version === 40)?.up;
    expect(sql).toContain('partner_names');
    expect(sql).not.toMatch(/\b(UPDATE|DELETE|DROP|ALTER)\b/i);
  });
  it('tách quan hệ cũ, đã đối chiếu và mâu thuẫn, không nhân đôi khách', () => {
    const input = { role: 'via_agency', legacyCodes: ['a','b'], codes: ['b','a','b'], reviewedBy: '' };
    expect(classifyLink(input)).toEqual({ source: 'confirmed', agencyTaxCodes: ['b','a'] });
    expect(classifyLink({ ...input, role: null })).toEqual({ source: 'legacy', agencyTaxCodes: ['a','b'] });
    expect(classifyLink({ ...input, legacyCodes: ['a',''] }).source).toBe('conflict');
    expect(classifyLink({ ...input, role: 'direct', codes: [] })).toEqual({ source: 'conflict', agencyTaxCodes: [] });
    expect(classifyLink({ ...input, codes: ['b'], reviewedBy: 'admin' }).source).toBe('reviewed');
    expect(classifyLink({ ...input, legacyCodes: [] }).source).toBe('confirmed');
  });
  it('chặn ghi trái quyền và tên trống trước khi truy vấn', async () => {
    const db = { query: vi.fn() };
    const user = { username: 'test' };
    await expect(savePartnerNames(db, user, '1234567890', {})).rejects.toMatchObject({ status: 403 });
    await expect(reviewPartnerLinks(db, user, '1234567890', {})).rejects.toMatchObject({ status: 403 });
    await expect(savePartnerNames(db, { ...user, permissions: { mstEdit: true } }, '1234567890',
      { fullName: ' ', shortName: '', expectedRevision: null })).rejects.toMatchObject({ status: 400 });
    expect(db.query).not.toHaveBeenCalled();
  });
});
