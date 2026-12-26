import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { buildReportData } from '../../packages/domain/src/reportingLegacyMath.js';
import { DEFAULT_RULES } from '../../packages/domain/src/reportingKpiComputation.js';
import { ReportingService } from '../../server-v4/src/modules/reporting/reportingService.ts';

// perf-read-speedup B2 (R6 mức unit): golden master chụp trên code CHƯA lọc trước trong buildReportData.
// Hash phải giữ nguyên sau tối ưu; lệch = sai công thức kỳ trước hoặc sai lọc — sửa code, KHÔNG sửa hash.

const STAFF = ['Trần Văn Minh', 'Nguyễn Thị Hương', 'Lan', 'Phạm Văn Sơn', 'Người Lạ', ''];
const TYPES = ['B11', 'A11', 'E31', 'G12', 'A12', 'E21', 'B13', 'H11'];
const LICENSES = [[], ['GP01'], ['GP01', 'GP02'], ['GP03'], []];

function pad(value) {
  return String(value).padStart(2, '0');
}

function isoOf(time) {
  const date = new Date(time);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

// Tờ khai rải 2025-10-01 → 2026-12-31, hai tờ mỗi hai ngày; thêm tờ ở mép kỳ, tờ xoá mềm,
// tờ không ngày, ngày dạng dd/mm/yyyy và dạng có giờ.
function buildRows() {
  const rows = [];
  const startMs = Date.UTC(2025, 9, 1);
  const endMs = Date.UTC(2026, 11, 31);
  let index = 0;
  for (let time = startMs; time <= endMs; time += 2 * 86400000) {
    for (let slot = 0; slot < 2; slot += 1) {
      index += 1;
      const iso = isoOf(time);
      const row = {
        so_tk: String((index % 5 === 0 ? 30500000000 : 10500000000) + index),
        date: iso,
        nhan_vien: STAFF[index % STAFF.length],
        loai_hinh: TYPES[index % TYPES.length],
        mst: `01000000${pad(index % 7)}`,
        cong_ty: `CÔNG TY ${index % 7}`,
        num_items: (index % 9) + 1,
        licenses: LICENSES[index % LICENSES.length].length,
        licenseCodes: LICENSES[index % LICENSES.length],
        ma_hq: ['18A3', '01PR', '', '03DA'][index % 4],
        team: index % 11 === 0 ? 'Tổ Cũ' : '',
      };
      if (index % 13 === 0) {
        row['Số dòng C/O'] = String((index % 4) + 1);
        row.has_co = true;
      }
      if (index % 17 === 0) {
        row.co_line_count = 2;
      }
      if (index % 19 === 0) {
        row.date = `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
      }
      if (index % 23 === 0) {
        row.date = `${iso}T23:30:00`;
      }
      if (index % 29 === 0) {
        row.deleted_at = '2026-12-01T00:00:00Z';
      }
      rows.push(row);
    }
  }
  const edges = ['2026-09-13', '2026-09-14', '2026-10-14', '2026-10-15', '2026-10-31', '2026-11-01',
    '2026-11-14', '2026-11-15', '2026-11-30', '2026-12-01', '2025-11-30', '2025-11-01'];
  edges.forEach((date, offset) => {
    rows.push({
      so_tk: String(10900000000 + offset),
      date,
      nhan_vien: STAFF[offset % 4],
      loai_hinh: TYPES[offset % TYPES.length],
      mst: '0100000099',
      cong_ty: 'CÔNG TY MÉP',
      num_items: 3,
      licenses: 1,
      licenseCodes: ['GP01'],
      ma_hq: '18A3',
    });
  });
  rows.push({ so_tk: '10999999999', date: '', nhan_vien: 'Lan', loai_hinh: 'B11', num_items: 2 });
  rows.push({ so_tk: '10999999998', nhan_vien: 'Lan', loai_hinh: 'B11', num_items: 2 });
  return rows;
}

const ROSTER = {
  version: 1,
  teams: [
    { id: 'team-ban-quan-ly', name: 'Ban quản lý', kind: 'management', members: [{ id: 'son', name: 'Phạm Văn Sơn' }] },
    { id: 't1', name: 'Tổ 1', members: [{ id: 'minh', name: 'Trần Văn Minh' }] },
    {
      id: 't2',
      name: 'Tổ 2',
      members: [
        { id: 'huong', name: 'Nguyễn Thị Hương', aliases: ['Huong NT'] },
        { id: 'lan', name: 'Lan' },
      ],
    },
  ],
};

const ADJUSTMENTS = [
  { id: 'a1', month: '2026-11', staffName: 'Lan', category: 'support', totalPoints: 2, quantity: 1, status: 'approved' },
  { id: 'a2', month: '2026-10', staffName: 'Trần Văn Minh', category: 'error', totalPoints: -1.5, quantity: 1, status: 'approved' },
  { id: 'a3', month: '2026-11', staffName: 'Nguyễn Thị Hương', category: 'support', totalPoints: 3, quantity: 2, status: 'pending' },
  { id: 'a4', month: '2026-09', staffName: 'Lan', category: 'support', totalPoints: 1, quantity: 1, status: 'rejected' },
  { id: 'a5', month: '2025-11', staffName: 'Phạm Văn Sơn', category: 'support', totalPoints: 4, quantity: 1, status: 'approved' },
];

const RULE_SET = {
  ...DEFAULT_RULES,
  id: 'default',
  name: 'Default KPI',
  updatedAt: '2026-03-01T00:00:00.000Z',
  license: { ...(DEFAULT_RULES.license || {}), defaultPoints: 0.5 },
};

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

// GOLDEN_PRINT=1: ghi hash + số liệu chính ra .tmp để kiểm bằng mắt khi chụp golden.
function print(...parts) {
  if (process.env.GOLDEN_PRINT) {
    appendFileSync('.tmp/golden-print.tmp.txt', `${parts.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' ')}\n`);
  }
}

function hashOf(value) {
  return createHash('sha256').update(stableStringify(value)).digest('hex');
}

function report(range) {
  return buildReportData(buildRows(), { roster: ROSTER, rules: RULE_SET, adjustments: ADJUSTMENTS, ...range });
}

function createService() {
  const snapshot = {
    declarations: buildRows(),
    roster: ROSTER,
    ruleCollection: { activeId: RULE_SET.id, sets: [RULE_SET] },
    activeRuleSet: RULE_SET,
    adjustments: ADJUSTMENTS,
    ruleTimeline: [],
    officeCatalog: { '18A3': 'HQ Bắc Ninh' },
    slipCatalog: null,
  };
  return new ReportingService({
    readReportingSnapshot: async () => snapshot,
    readRawMonthlyAggregateSnapshot: async () => null,
    readRawDefaultMonthlyAggregateSnapshot: async () => null,
  }, { now: () => new Date('2026-12-18T10:00:00+07:00') });
}

async function view(query) {
  const { meta: _meta, ...payload } = await createService().getView(query);
  return payload;
}

async function compareSummaryWithGolden(query, expectedHash) {
  const [full, summary] = await Promise.all([view(query), view({ ...query, rows: false })]);
  const omitRows = ({ rows: _rows, ...item }) => item;
  const oldSummary = {
    ...full,
    staff: { ...full.staff, items: full.staff.items.map(omitRows) },
    teams: { ...full.teams, items: full.teams.items.map(omitRows) },
  };
  // Mốc cũ còn dòng chi tiết lồng trong thành viên. Giữ mốc để kiểm tra số liệu trước.
  expect(hashOf(oldSummary)).toBe(expectedHash);
  expect(oldSummary.teams.items.some((team) => team.members.some((member) => member.rows?.length))).toBe(true);
  expect(summary).toEqual({
    ...oldSummary,
    teams: { ...oldSummary.teams, items: oldSummary.teams.items.map((team) => ({
      ...team,
      members: team.members.map(omitRows),
    })) },
  });
}

// Chụp 2026-12-18 trên HEAD (co.js + reportingLegacyMath.js chưa sửa), múi giờ máy UTC+7.
// Cập nhật 2026-12-19 cho fix ô nhiễm GROUP_REGISTRY (kpiAdjustments.js): vỏ zero của nhóm động
// ('error' trong fixture) không còn xuất hiện trên nhân viên/kỳ không có phiếu loại đó.
// Đã xác minh bằng diff cấu trúc trước/sau: 88 vỏ zero bị gỡ, mọi số liệu khác nguyên vẹn
// (.tmp/verify-adjust-diff.tmp.mjs, VERDICT PASS). Hash mới chụp lại trên output đã sạch vỏ.
// Cập nhật 2026-12-20 (spec staff-hq-tab R1): dòng chi tiết thêm khoá `ma_hq`. Đã xác minh: băm
// lại sau khi bỏ khoá `ma_hq` thì cả 9 hash khớp đúng giá trị cũ — không giá trị nào khác đổi.
// Cập nhật 2026-12-20 (spec hq-view-upgrade V1): mỗi chi cục thêm staff/imports/exports/kpi/unassigned/
// companyCount/topCompanies/timeline/prevDecls, báo cáo thêm officesPreviousOnly/officesTimelineUnit.
// Đã xác minh: bỏ đúng các khoá mới đó thì cả 9 hash khớp giá trị cũ.
// Cập nhật 2026-12-21 (spec company-view-redo T1/T2): summary thêm `comparison`, companyInsights thêm
// previousOnly và mỗi doanh nghiệp thêm prevSame/prevFull/lastBefore/status/channels/agency/monthly/
// types/offices/imports/exports/days;
// dịch vụ cố định đồng hồ 18/12/2026 (kỳ 11/2026 đã hết nên kỳ so sánh = cả tháng 10). Đã xác minh bằng
// so sánh cấu trúc mã HEAD với mã mới trên chính bộ dữ liệu này (3 kỳ): chỉ thêm các khoá mới, không giá trị
// cũ nào đổi; 6 hash buildReportData giữ nguyên. Kỳ đang chạy thì chỉ prevDecls của chi cục đổi (cùng số ngày).
const GOLDEN = {
  reportMonth: '873ccf2c0c153c9c993d13f7e1d34e1b1652e7c749d4838c5c4b75d173a5fce4',
  reportQuarter: 'a4cda0d7c7b40c3ba65024fdc485e4b5e6f39676672a30cada300a740c1fe2b2',
  reportShifted: '74caf9928dbbe98f9661551bc6f5888951081e4326cfdd0dfe379f00ab0a9b2f',
  reportFromOnly: 'c27a54025aac5e92f5e44da21d1d86976091a6ae37a115d3942ab1a69ffb7dca',
  reportAll: '51ce02ea69665f81dc133c8ef562f607a0a30f5b09bfd00bcbfd1d84583e438f',
  viewMonthRows: '65cb14ae1a49ee458f98dd2a9c0df42fed3015e9a70725f0dba29ef94263a50d',
  viewMonthNoRows: 'f923b24d2649dee9faec19ee3d7896aa73b419ef0086a79a089b1ec326fa779f',
  view12Months: '1eb5be1773076cf50d1489f658e042b77bfe5f1a7e0e614dd8f8fdf4257436cc',
  detailStaff: 'ef4c51eb3086ad8c8ae894e1a4e028286e089702eb46a664d7555fb5060a429e',
};

describe('golden master báo cáo (perf-read-speedup B2, R6)', () => {
  it('buildReportData kỳ 1 tháng 11/2026', () => {
    const data = report({ from: '2026-11-01', to: '2026-11-30' });
    print('reportMonth', hashOf(data), JSON.stringify(data.trend?.comparison), data.summary);
    expect(data.summary.decls).toBeGreaterThan(0);
    expect(data.trend.comparison.previous.decls).toBeGreaterThan(0);
    expect(hashOf(data)).toBe(GOLDEN.reportMonth);
  });

  it('buildReportData kỳ 3 tháng 09-11/2026', () => {
    const data = report({ from: '2026-09-01', to: '2026-11-30' });
    print('reportQuarter', hashOf(data), JSON.stringify(data.trend?.comparison));
    expect(hashOf(data)).toBe(GOLDEN.reportQuarter);
  });

  it('buildReportData kỳ lệch tháng 15/10 → 14/11/2026 (kỳ trước 14/09 → 14/10)', () => {
    const data = report({ from: '2026-10-15', to: '2026-11-14' });
    print('reportShifted', hashOf(data), JSON.stringify(data.trend?.comparison));
    expect(hashOf(data)).toBe(GOLDEN.reportShifted);
  });

  it('buildReportData chỉ có ngày bắt đầu: không lọc trước', () => {
    const data = report({ from: '2026-11-01' });
    print('reportFromOnly', hashOf(data), data.summary);
    expect(hashOf(data)).toBe(GOLDEN.reportFromOnly);
  });

  it('buildReportData không có kỳ', () => {
    const data = report({});
    print('reportAll', hashOf(data), data.summary);
    expect(hashOf(data)).toBe(GOLDEN.reportAll);
  });

  it('ReportingService.getView tháng 11/2026 có dòng chi tiết', async () => {
    const payload = await view({ from: '2026-11-01', to: '2026-11-30' });
    print('viewMonthRows', hashOf(payload), payload.summary.summary, payload.summary.previous?.summary);
    expect(hashOf(payload)).toBe(GOLDEN.viewMonthRows);
  });

  it('ReportingService.getView tháng 11/2026 rows=false', async () => {
    await compareSummaryWithGolden({ from: '2026-11-01', to: '2026-11-30' }, GOLDEN.viewMonthNoRows);
  });

  it('ReportingService.getView 12 tháng 12/2025 → 11/2026', async () => {
    await compareSummaryWithGolden({ from: '2025-12-01', to: '2026-11-30' }, GOLDEN.view12Months);
  });

  it('ReportingService.getDetail dòng của một nhân viên tháng 11/2026', async () => {
    const rows = await createService().getDetail({ from: '2026-11-01', to: '2026-11-30' }, 'staff', 'lan');
    print('detailStaff', hashOf(rows), rows.length);
    expect(rows.length).toBeGreaterThan(0);
    expect(hashOf(rows)).toBe(GOLDEN.detailStaff);
  });
});
