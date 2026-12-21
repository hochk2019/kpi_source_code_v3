import { describe, expect, it } from 'vitest';

import { buildAgencyOverview } from '../../server-v4/src/modules/hq-agencies/agencyOverview.ts';

const catalogItem = (label: string, extra: Record<string, unknown> = {}) => ({
  id: `id-${label}`, taxCode: '', fullName: '', shortName: label, label, labelNormalized: label.toLowerCase(), usageCount: 0, needsReview: true, updatedAt: '', ...extra,
});

const facts = () => ({
  catalog: [catalogItem('JNB', { taxCode: '0107332632', fullName: 'Công ty TNHH JNB Logistics', needsReview: false })],
  bindings: [
    { taxCode: '0100000001', company: 'Công ty A', agents: ['JNB'] },
    { taxCode: '0100000002', company: 'Công ty B', agents: ['KORNET', 'JNB'] },
    { taxCode: '0100000003', company: 'Công ty C', agents: ['KORNET'] },
  ],
  staff: [
    { taxCode: '0100000001', personImport: 'Nguyễn Văn Học', personExport: 'Nguyễn Văn Học', company: '' },
    { taxCode: '0100000002', personImport: 'Phạm Văn Tuấn', personExport: 'Nguyễn Thị Thu', company: '' },
  ],
  stats: [
    { taxCode: '0100000001', company: 'CÔNG TY A', m0: 5, m1: 7, d90: 20, lastDate: '2026-12-18', lastAgencyText: 'JNB' },
    { taxCode: '0100000003', company: 'CÔNG TY C', m0: 0, m1: 0, d90: 0, lastDate: '2026-03-01', lastAgencyText: 'KORNET' },
    { taxCode: '0100000009', company: 'CÔNG TY Z', m0: 2, m1: 1, d90: 4, lastDate: '2026-12-10', lastAgencyText: 'FEG' },
    { taxCode: '0100000010', company: 'CÔNG TY Y', m0: 0, m1: 0, d90: 0, lastDate: '2026-01-10', lastAgencyText: 'FEG' },
  ],
  machines: [
    { pc: 'VN-NETWORK', kind: 'external', agencyText: 'KORNET', declarations: 9 },
    { pc: 'VN-NETWORK', kind: 'external', agencyText: '', declarations: 1 },
    { pc: 'MAYCHU', kind: 'pending', agencyText: 'KORNET, JNB', declarations: 5 },
    { pc: 'MRHOC', kind: 'staff', agencyText: 'JNB', declarations: 50 },
    { pc: 'MIXED', kind: 'pending', agencyText: 'JNB', declarations: 2 },
    { pc: 'MIXED', kind: 'pending', agencyText: '', declarations: 3 },
  ],
});

describe('buildAgencyOverview (spec agency-machine-triage L1)', () => {
  it('gộp đại lý trong danh mục và tên đang gán chưa có trong danh mục', () => {
    const { agencies } = buildAgencyOverview(facts());
    expect(agencies.map((a) => [a.label, a.inCatalog])).toEqual([['JNB', true], ['KORNET', false]]);
    const jnb = agencies[0];
    expect(jnb).toMatchObject({ id: 'id-JNB', fullName: 'Công ty TNHH JNB Logistics', taxCode: '0107332632', needsReview: false });
    expect(agencies[1]).toMatchObject({ id: null, needsReview: true, fullName: '' });
  });

  it('mỗi doanh nghiệp có người phụ trách, số tờ, đại lý khác; sắp nhiều tờ 90 ngày trước', () => {
    const jnb = buildAgencyOverview(facts()).agencies[0];
    expect(jnb.companies).toEqual([
      { mst: '0100000001', company: 'Công ty A', personImport: 'Nguyễn Văn Học', personExport: 'Nguyễn Văn Học', m0: 5, m1: 7, d90: 20, lastDate: '2026-12-18', otherAgencies: [] },
      { mst: '0100000002', company: 'Công ty B', personImport: 'Phạm Văn Tuấn', personExport: 'Nguyễn Thị Thu', m0: 0, m1: 0, d90: 0, lastDate: '', otherAgencies: ['KORNET'] },
    ]);
  });

  it('máy của đại lý: máy ngoài hoặc chờ phân loại có từ 60% tờ ghi tên đại lý', () => {
    const [jnb, kornet] = buildAgencyOverview(facts()).agencies;
    expect(kornet.machines).toEqual([{ pc: 'VN-NETWORK', kind: 'external', declarations: 10 }, { pc: 'MAYCHU', kind: 'pending', declarations: 5 }]);
    expect(jnb.machines).toEqual([{ pc: 'MAYCHU', kind: 'pending', declarations: 5 }]);
  });

  it('gợi ý gán: MST chưa có đại lý, 90 ngày có tờ khai ghi đại lý', () => {
    expect(buildAgencyOverview(facts()).suggestions).toEqual([
      { mst: '0100000009', company: 'CÔNG TY Z', agencyText: 'FEG', agencies: ['FEG'], d90: 4, personImport: '' },
    ]);
  });
});
