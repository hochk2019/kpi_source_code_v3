// Regression test: loi co san — GROUP_REGISTRY o muc module bi o nhiem cheo giua cac lan tinh.
// Truoc khi sua: neu mot lan tinh gap loai phieu tuy bien (custom-*), cac lan tinh SAU Do
// deu co them vo zero cua loai do trong adjustmentSummary — output phu thuoc lich su request.
// Sau khi sua: tap key chi gom nhom tinh (static config) + loai thuc su co trong du lieu LAN TINH DO.
import { describe, expect, it } from 'vitest';
import { buildReportData } from '../packages/domain/src/reportingLegacyMath.js';

const RULE_SET = {
  id: 'rule-test',
  name: 'Test',
  kpiRules: { basePoints: 1, typePoints: {}, licensePoints: {}, licenseTypes: [] },
  coConfig: {},
};

const ROSTER = {
  version: 1,
  teams: [
    { id: 't-test', name: 'To Test', members: [{ id: 'nvtest', name: 'Nguyen Van Test' }] },
  ],
};

function rows() {
  return [
    {
      so_tk: '10500000001',
      date: '2026-12-05',
      nhan_vien: 'Nguyen Van Test',
      loai_hinh: 'A11',
      mst: '0100000001',
      cong_ty: 'CTY TEST',
      num_items: 2,
      licenses: 0,
      licenseCodes: [],
      ma_hq: '18A3',
    },
  ];
}

function customAdjustment() {
  return {
    id: 'adj-pollution-1',
    month: '2026-12',
    category: 'custom-zzpollution-check',
    status: 'approved',
    staffName: 'Nguyen Van Test',
    teamName: 'To Test',
    totalPoints: 1,
    quantity: 1,
  };
}

const RANGE = { from: '2026-12-01', to: '2026-12-31' };

describe('adjustment registry pollution (loi co san, sua trong perf-read-speedup)', () => {
  it('lan tinh khong co adjustment tuy bien thi adjustmentSummary khong chua vo custom do', () => {
    // Lan 1: co adjustment custom — dang ky nhom custom-zzpollution-check vao registry.
    const withCustom = buildReportData(rows(), {
      roster: ROSTER,
      rules: RULE_SET,
      adjustments: [customAdjustment()],
      ...RANGE,
    });
    const firstStaff = withCustom.staff?.list?.[0];
    expect(firstStaff).toBeTruthy();
    const firstKeys = Object.keys(firstStaff?.adjustmentSummary ?? {});
    expect(firstKeys).toContain('custom_zzpollution_check');

    // Lan 2: du lieu khong he co adjustment custom do — key khong duoc xuat hien.
    const withoutCustom = buildReportData(rows(), {
      roster: ROSTER,
      rules: RULE_SET,
      adjustments: [],
      ...RANGE,
    });
    const secondStaff = withoutCustom.staff?.list?.[0];
    expect(secondStaff).toBeTruthy();
    const secondKeys = Object.keys(secondStaff?.adjustmentSummary ?? {});
    expect(secondKeys).not.toContain('custom_zzpollution_check');
    // Nhom tinh van luon co mat (giu nguyen shape cu cho UI).
    expect(secondKeys).toContain('cancel');
    expect(secondKeys).toContain('support');
  });
});
