import { describe, expect, it } from 'vitest';
import {
  agentsAfter,
  agencyInsights,
  agencyTotals,
  filterOverviewAgencies,
  missingLabels,
  overviewSummary,
  staffTally,
} from '../src/components/hq-agency-catalog/model/agencyOverviewModel.js';

const company = (mst, over = {}) => ({ mst, company: `Công ty ${mst}`, personImport: '', personExport: '', m0: 0, m1: 0, d90: 0, lastDate: '', otherAgencies: [], ...over });
const OVERVIEW = {
  today: '2026-12-21',
  agencies: [
    { id: 'a1', label: 'JNB', fullName: 'Công ty TNHH JNB Logistics', taxCode: '0107332632', shortName: 'JNB', inCatalog: true, needsReview: false, machines: [{ pc: 'ADMIN', kind: 'pending', declarations: 118 }],
      companies: [company('01', { m0: 5, m1: 7, d90: 20, personImport: 'Nguyễn Văn Học', personExport: 'Nguyễn Văn Học' }), company('02', { personImport: 'Phạm Văn Tuấn', personExport: 'Nguyễn Thị Thu', otherAgencies: ['KORNET'] })] },
    { id: null, label: 'KORNET', fullName: '', taxCode: '', shortName: 'KORNET', inCatalog: false, needsReview: true, machines: [],
      companies: [company('02', { otherAgencies: ['JNB'] }), company('03', { m0: 2, d90: 3, personImport: 'Nguyễn Văn Học' })] },
    { id: 'a3', label: 'FEG', fullName: '', taxCode: '', shortName: 'FEG', inCatalog: true, needsReview: true, machines: [], companies: [] },
  ],
  suggestions: [{ mst: '09', company: 'Công ty Z', agencyText: 'FEG', agencies: ['FEG'], d90: 4, personImport: '' }],
};

describe('agencyOverviewModel (spec agency-machine-triage L1)', () => {
  it('tổng: số doanh nghiệp tính một lần dù có 2 đại lý; số cần bổ sung; tờ khai tháng', () => {
    expect(overviewSummary(OVERVIEW)).toEqual({
      agencyCount: 3, notInCatalog: 1, needsReview: 2, companies: 3, activeCompanies: 2, inactiveCompanies: 1,
      monthTotal: 7, top: { label: 'JNB', m0: 5 }, suggestions: 1, multiAgency: 1,
    });
    expect(agencyTotals(OVERVIEW.agencies[0])).toEqual({ companies: 2, active: 1, m0: 5, m1: 7 });
    expect(missingLabels(OVERVIEW)).toEqual(['KORNET']);
  });

  it('lọc theo chữ (đại lý, doanh nghiệp, MST, không dấu) và theo nhóm', () => {
    expect(filterOverviewAgencies(OVERVIEW.agencies, { query: 'jnb logistics' }).map((a) => a.label)).toEqual(['JNB']);
    expect(filterOverviewAgencies(OVERVIEW.agencies, { query: '03' }).map((a) => a.label)).toEqual(['KORNET']);
    expect(filterOverviewAgencies(OVERVIEW.agencies, { filter: 'review' }).map((a) => a.label)).toEqual(['KORNET', 'FEG']);
    expect(filterOverviewAgencies(OVERVIEW.agencies, { filter: 'busy' }).map((a) => a.label)).toEqual(['JNB', 'KORNET']);
  });

  it('nhân viên phụ trách: đếm mỗi người một lần cho mỗi doanh nghiệp, nhiều nhất trước', () => {
    expect(staffTally(OVERVIEW.agencies[0])).toEqual([['Nguyễn Thị Thu', 1], ['Nguyễn Văn Học', 1], ['Phạm Văn Tuấn', 1]]);
  });

  it('nhận định cho đại lý đang chọn', () => {
    expect(agencyInsights(OVERVIEW.agencies[1]).map((i) => i.kind)).toEqual(['missing', 'inactive']);
    expect(agencyInsights(OVERVIEW.agencies[0]).map((i) => i.kind)).toEqual(['inactive', 'machines']);
  });

  it('danh sách đại lý mới của một doanh nghiệp khi thêm / chuyển / gỡ', () => {
    const c = { otherAgencies: ['KORNET'] };
    expect(agentsAfter(c, 'JNB', 'add')).toEqual(['KORNET', 'JNB']);
    expect(agentsAfter(c, 'JNB', 'move', 'G&B')).toEqual(['KORNET', 'G&B']);
    expect(agentsAfter(c, 'JNB', 'move', 'KORNET')).toEqual(['KORNET']);
    expect(agentsAfter(c, 'JNB', 'remove')).toEqual(['KORNET']);
    expect(agentsAfter({ otherAgencies: [] }, 'JNB', 'remove')).toEqual([]);
  });
});
