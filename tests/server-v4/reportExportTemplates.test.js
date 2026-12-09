import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

import {
  generateAllStaffReport,
  generateAllTeamReport,
  generateStaffReport,
  generateTeamReport,
} from '../../packages/backend-shared/src/reporting/reportExport.js';

const RULES = { name: 'Rule test' };
const RANGE = { from: '2026-11-01', to: '2026-11-30' };

function declaration(overrides) {
  return {
    date: '2026-11-02',
    so_tk: 'TK0',
    cong_ty: 'Cong ty A',
    mst: '0100000001',
    kpi: 1,
    num_items: 1,
    licenses: 0,
    licenseCodes: [],
    ...overrides,
  };
}

const STAFF_ROWS = [
  declaration({ so_tk: 'TK1', kpi: 1.5, licenseCodes: ['GP1'] }),
  declaration({ so_tk: 'TK2', kpi: 2.5, licenseCodes: ['GP2'] }),
  declaration({ so_tk: 'TK3', date: '2026-11-03', kpi: 1 }),
];

function staffSection(overrides = {}) {
  return {
    key: 'an',
    name: 'An',
    teamLabel: 'To 1',
    rows: STAFF_ROWS,
    stats: { decls: 3, kpi: 5, import: 3, export: 0, items: 3, co: 0, coLines: 0, licenses: 2, licenseCount: 2 },
    ...overrides,
  };
}

async function readWorkbook(result) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(result.buffer);
  return workbook;
}

function rowsOf(sheet) {
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    rows.push(row.values.slice(1).map((value) => (value === null || value === undefined ? '' : value)));
  });
  return rows;
}

function mergeCount(sheet) {
  return Object.keys(sheet._merges || {}).length;
}

function metricMap(rows) {
  const map = new Map();
  rows.forEach((row) => {
    if (typeof row[0] === 'string' && row[0] && row.length > 1 && row[1] !== '') {
      map.set(row[0], row[1]);
    }
  });
  return map;
}

describe('File Excel máy chủ theo thiết kế mới (E5)', () => {
  it('file nhân viên có 4 trang tính đúng thứ tự, không ô trộn', async () => {
    const wb = await readWorkbook(await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }));
    expect(wb.worksheets.map((sheet) => sheet.name)).toEqual(['Tổng quan', 'Theo ngày', 'Công ty', 'Tờ khai']);
    wb.worksheets.forEach((sheet) => {
      expect(mergeCount(sheet)).toBe(0);
    });
  });

  it('file nhân viên có dòng Hạng trong kỳ khi payload kèm staffList', async () => {
    const binh = staffSection({ key: 'binh', name: 'Bình' });
    const an = staffSection();
    const chi = staffSection({ key: 'chi', name: 'Chi', countOnly: true });
    const unassigned = staffSection({ key: '__unassigned_staff__', name: 'Chưa gán' });
    const staffList = [binh, an, chi, unassigned];
    const wb = await readWorkbook(await generateStaffReport({ staff: an, staffList, range: RANGE, rules: RULES }));
    const metrics = metricMap(rowsOf(wb.worksheets[0]));
    expect(metrics.get('Hạng trong kỳ')).toBe('2 / 2');
  });

  it('nhân viên chỉ đếm số tờ không có dòng Hạng trong kỳ', async () => {
    const chi = staffSection({ key: 'chi', name: 'Chi', countOnly: true });
    const an = staffSection();
    const wb = await readWorkbook(await generateStaffReport({ staff: chi, staffList: [an, chi], range: RANGE, rules: RULES }));
    const metrics = metricMap(rowsOf(wb.worksheets[0]));
    expect(metrics.has('Hạng trong kỳ')).toBe(false);
  });

  it('không có staffList thì không có dòng Hạng trong kỳ', async () => {
    const wb = await readWorkbook(await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }));
    const metrics = metricMap(rowsOf(wb.worksheets[0]));
    expect(metrics.has('Hạng trong kỳ')).toBe(false);
  });

  it('trang Tổng quan có tiêu đề, dòng thông tin và đủ chỉ tiêu hai cột', async () => {
    const wb = await readWorkbook(await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }));
    const rows = rowsOf(wb.worksheets[0]);
    expect(rows[0][0]).toBe('BÁO CÁO KPI – NHÂN VIÊN');
    const labels = rows.map((row) => row[0]);
    expect(labels).toContain('Nhân viên');
    expect(labels).toContain('Tổ đội');
    expect(labels).toContain('Chỉ tiêu');
    const metrics = metricMap(rows.slice(rows.findIndex((row) => row[0] === 'Chỉ tiêu') + 1));
    expect(metrics.get('Tổng số tờ khai')).toBe(3);
    expect(metrics.get('Tờ khai nhập')).toBe(3);
    expect(metrics.get('Tờ khai xuất')).toBe(0);
    expect(metrics.get('Tổng điểm KPI')).toBe(5);
    expect(metrics.get('Điểm cộng trừ')).toBe(0);
    expect(metrics.get('Tổng điểm sau cộng trừ')).toBe(5);
    expect(metrics.get('Trung bình điểm/tờ khai')).toBe(1.7);
    expect(metrics.get('Tổng mục hàng')).toBe(3);
    expect(metrics.get('Số doanh nghiệp phục vụ')).toBe(1);
    expect(metrics.get('Số giấy phép hợp lệ')).toBe(2);
    expect(metrics.get('Mã giấy phép (khác nhau)')).toBe(2);
    expect(metrics.get('Tờ khai có giấy phép')).toBe(2);
    expect(metrics.get('Tờ khai có C/O')).toBe(0);
    expect(metrics.get('Tổng dòng áp C/O')).toBe(0);
  });

  it('trang Tổng quan có dòng điều chỉnh theo từng loại khi phát sinh', async () => {
    const adjustmentSummary = {
      support: { key: 'support', label: 'Hỗ trợ', order: 1, points: 3, quantity: 2 },
    };
    // Shape production thật: stats.kpi của read model ĐÃ bao gồm điểm điều chỉnh
    // (reportingLegacyMath cộng totalPoints vào stats.kpi) — 5 điểm tờ khai + 3 điều chỉnh = 8.
    const productionStats = { decls: 3, kpi: 8, import: 3, export: 0, items: 3, co: 0, coLines: 0, licenses: 2, licenseCount: 2 };
    const wb = await readWorkbook(
      await generateStaffReport({
        staff: staffSection({ adjustmentSummary, stats: productionStats }),
        range: RANGE,
        rules: RULES,
      }),
    );
    const rows = rowsOf(wb.worksheets[0]);
    const metrics = metricMap(rows.slice(rows.findIndex((row) => row[0] === 'Chỉ tiêu') + 1));
    // Khớp ngữ nghĩa trang (StaffDetailDialog): Điểm KPI thuần = stats.kpi − điều chỉnh = 8 − 3 = 5;
    // Tổng sau cộng trừ = stats.kpi = 8 — tuyệt đối không cộng điều chỉnh lần nữa (11 là sai).
    expect(metrics.get('Tổng điểm KPI')).toBe(5);
    expect(metrics.get('Điểm cộng trừ')).toBe(3);
    expect(metrics.get('Tổng điểm sau cộng trừ')).toBe(8);
    expect(metrics.get('Điều chỉnh – Hỗ trợ (2 lượt)')).toBe(3);
  });

  it('trang Theo ngày là bảng phẳng: tiêu đề hàng 1, freeze, autofilter', async () => {
    const wb = await readWorkbook(await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }));
    const sheet = wb.getWorksheet('Theo ngày');
    const rows = rowsOf(sheet);
    expect(rows[0].slice(0, 5)).toEqual(['STT', 'Ngày', 'Thứ', 'Tờ khai', 'Điểm KPI']);
    expect(rows).toHaveLength(3);
    expect(rows[1].slice(1, 5)).toEqual(['02/11/2026', 'Thứ Hai', 2, 4]);
    expect(rows[2].slice(1, 5)).toEqual(['03/11/2026', 'Thứ Ba', 1, 1]);
    expect(sheet.views?.[0]?.state).toBe('frozen');
    expect(sheet.views?.[0]?.ySplit).toBe(1);
    expect(sheet.autoFilter).toBeTruthy();
  });

  it('trang Tờ khai là bảng phẳng có đủ 3 tờ khai', async () => {
    const wb = await readWorkbook(await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }));
    const sheet = wb.getWorksheet('Tờ khai');
    const rows = rowsOf(sheet);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toContain('Ngày');
    expect(rows[0]).toContain('Số tờ khai');
  });

  it('không có trang Theo ngày khi không tờ khai nào trong kỳ', async () => {
    const wb = await readWorkbook(
      await generateStaffReport({ staff: staffSection({ rows: [] }), range: RANGE, rules: RULES }),
    );
    expect(wb.worksheets.map((sheet) => sheet.name)).not.toContain('Theo ngày');
  });

  it('file tổng hợp nhân viên: trang Nhân viên có cột Hạng, Ghi chú; tổng quan có chỉ số hệ thống', async () => {
    const wb = await readWorkbook(
      await generateAllStaffReport({ staffList: [staffSection()], summary: {}, range: RANGE, rules: RULES }),
    );
    expect(wb.worksheets.map((sheet) => sheet.name)).toEqual(['Tổng quan', 'Nhân viên', 'Công ty']);
    const staffRows = rowsOf(wb.getWorksheet('Nhân viên'));
    expect(staffRows[0]).toContain('Hạng');
    expect(staffRows[0]).toContain('Ghi chú');
    const overview = rowsOf(wb.worksheets[0]);
    const metrics = metricMap(overview.slice(overview.findIndex((row) => row[0] === 'Chỉ tiêu') + 1));
    expect(metrics.has('Số nhân viên có tờ khai')).toBe(true);
    expect(metrics.get('Số nhân viên có tờ khai')).toBe(1);
    expect(metrics.has('Số doanh nghiệp')).toBe(true);
  });

  it('file tổng hợp tổ đội: trang Tổ đội có cột Tỷ trọng điểm (%)', async () => {
    const wb = await readWorkbook(
      await generateAllTeamReport({
        teamList: [staffSection({ name: 'To 1', memberNames: ['An'] })],
        summary: {},
        range: RANGE,
        rules: RULES,
      }),
    );
    expect(wb.worksheets.map((sheet) => sheet.name)).toEqual(['Tổng quan', 'Tổ đội', 'Công ty']);
    const teamRows = rowsOf(wb.getWorksheet('Tổ đội'));
    expect(teamRows[0]).toContain('Tỷ trọng điểm (%)');
  });

  it('file tổ đội có trang Theo ngày và ghi chú chỉ đếm số tờ khi countOnly', async () => {
    const wb = await readWorkbook(
      await generateTeamReport({
        team: staffSection({ name: 'To 1', memberNames: ['An'], countOnly: true }),
        range: RANGE,
        rules: RULES,
      }),
    );
    expect(wb.worksheets.map((sheet) => sheet.name)).toEqual(['Tổng quan', 'Theo ngày', 'Công ty', 'Tờ khai']);
    const overview = rowsOf(wb.worksheets[0]);
    const flat = overview.flat().filter((v) => typeof v === 'string');
    expect(flat.some((text) => text.includes('Chỉ đếm số tờ'))).toBe(true);
  });

  it('trang bảng cấu hình in A4 ngang, fit vừa chiều rộng', async () => {
    const wb = await readWorkbook(await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }));
    const sheet = wb.getWorksheet('Tờ khai');
    expect(sheet.pageSetup.orientation).toBe('landscape');
    expect(sheet.pageSetup.paperSize).toBe(9);
    expect(sheet.pageSetup.fitToWidth).toBe(1);
  });

  it('giữ nguyên tên file xuất', async () => {
    const staff = await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES });
    expect(staff.filename).toBe('bao-cao-kpi-nhan-vien-an.xlsx');
    const allStaff = await generateAllStaffReport({ staffList: [staffSection()], summary: {}, range: RANGE, rules: RULES });
    expect(allStaff.filename).toBe('bao-cao-kpi-nhan-vien-tong-hop.xlsx');
  });
});
