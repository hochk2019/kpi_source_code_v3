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
    stats: { decls: 3, kpi: 5, import: 3, export: 0, items: 3, co: 0, coLines: 0 },
    ...overrides,
  };
}

async function readSheet(result) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(result.buffer);
  const sheet = workbook.worksheets[0];
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    rows.push(row.values.slice(1).map((value) => (value === null || value === undefined ? '' : value)));
  });
  return { name: sheet.name, rows };
}

function titles(rows) {
  return rows.map((row) => row[0]).filter((text) => typeof text === 'string' && /^\d\. /.test(text));
}

function tableAfter(rows, titlePrefix) {
  const start = rows.findIndex((row) => typeof row[0] === 'string' && row[0].startsWith(titlePrefix));
  const header = rows[start + 1];
  const body = [];
  for (let i = start + 2; i < rows.length; i += 1) {
    if (typeof rows[i][0] === 'string' && /^\d\. /.test(rows[i][0])) break;
    body.push(rows[i]);
  }
  return { header, body };
}

describe('Excel máy chủ bám theo trang báo cáo (E3)', () => {
  it('bốn file dùng tên trang tính có dấu', async () => {
    const staff = await readSheet(await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }));
    const team = await readSheet(
      await generateTeamReport({ team: staffSection({ name: 'To 1', memberNames: ['An'] }), range: RANGE, rules: RULES }),
    );
    const allStaff = await readSheet(
      await generateAllStaffReport({ staffList: [staffSection()], summary: {}, range: RANGE, rules: RULES }),
    );
    const allTeam = await readSheet(
      await generateAllTeamReport({ teamList: [staffSection({ name: 'To 1' })], summary: {}, range: RANGE, rules: RULES }),
    );
    expect([staff.name, team.name, allStaff.name, allTeam.name]).toEqual([
      'Nhân viên',
      'Tổ đội',
      'Tổng hợp nhân viên',
      'Tổng hợp tổ đội',
    ]);
  });

  it('tổng quát có dòng "Tờ khai có giấy phép" sau "Số giấy phép hợp lệ" và đánh số lại', async () => {
    const { rows } = await readSheet(
      await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }),
    );
    const { body } = tableAfter(rows, '1. ');
    const labels = body.map((row) => row[1]);
    const at = labels.indexOf('Số giấy phép hợp lệ');
    expect(labels[at + 1]).toBe('Tờ khai có giấy phép');
    expect(body[at + 1][2]).toBe(2);
    expect(body[at + 1][0]).toBe('7');
    expect(labels[at + 2]).toBe('Tờ khai có C/O');
    expect(body[at + 2][0]).toBe('8');
    expect(body.at(-1)[0]).toBe(String(body.length));
  });

  it('file nhân viên có mục "3. Theo ngày trong kỳ" và mục chi tiết đổi thành "4."', async () => {
    const { rows } = await readSheet(
      await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }),
    );
    expect(titles(rows)).toEqual([
      '1. Báo cáo tổng quát',
      '2. Báo cáo tổng hợp theo Công ty',
      '3. Theo ngày trong kỳ',
      '4. Báo cáo chi tiết theo Tờ khai',
    ]);
    const { header, body } = tableAfter(rows, '3. Theo ngày trong kỳ');
    expect(header.slice(0, 5)).toEqual(['STT', 'Ngày', 'Thứ', 'Tờ khai', 'Điểm KPI']);
    expect(body).toHaveLength(2);
    expect(body[0].slice(1, 5)).toEqual(['02/11/2026', 'Thứ Hai', 2, 4]);
    expect(body[1].slice(1, 5)).toEqual(['03/11/2026', 'Thứ Ba', 1, 1]);
  });

  it('file tổ đội cũng có mục theo ngày', async () => {
    const { rows } = await readSheet(
      await generateTeamReport({
        team: staffSection({ name: 'To 1', memberNames: ['An'] }),
        range: RANGE,
        rules: RULES,
      }),
    );
    expect(titles(rows)).toContain('3. Theo ngày trong kỳ');
    expect(titles(rows)).toContain('4. Báo cáo chi tiết theo Tờ khai');
  });

  it('không có kỳ thì bỏ mục theo ngày và giữ "3. Báo cáo chi tiết theo Tờ khai"', async () => {
    const { rows } = await readSheet(
      await generateStaffReport({ staff: staffSection(), range: {}, rules: RULES }),
    );
    expect(titles(rows)).toEqual([
      '1. Báo cáo tổng quát',
      '2. Báo cáo tổng hợp theo Công ty',
      '3. Báo cáo chi tiết theo Tờ khai',
    ]);
  });

  it('kỳ có ngày nhưng không ngày nào có tờ khai thì bỏ mục theo ngày', async () => {
    const { rows } = await readSheet(
      await generateStaffReport({
        staff: staffSection(),
        range: { from: '2026-12-01', to: '2026-12-31' },
        rules: RULES,
      }),
    );
    expect(titles(rows)).not.toContain('3. Theo ngày trong kỳ');
  });

  it('tổng hợp nhân viên có cột Hạng (người chỉ đếm số tờ để trống) và Tờ khai có giấy phép', async () => {
    const { rows } = await readSheet(
      await generateAllStaffReport({
        staffList: [
          staffSection({ key: 'an', name: 'An' }),
          staffSection({ key: 'binh', name: 'Binh', countOnly: true }),
          staffSection({ key: 'chi', name: 'Chi' }),
        ],
        summary: {},
        range: RANGE,
        rules: RULES,
      }),
    );
    const { header, body } = tableAfter(rows, '2. ');
    expect(header.slice(0, 3)).toEqual(['STT', 'Hạng', 'Nhân viên']);
    expect(header[header.indexOf('Số GP') + 1]).toBe('Tờ khai có giấy phép');
    expect(body.map((row) => row[1])).toEqual([1, '', 2]);
    expect(body[0][header.indexOf('Tờ khai có giấy phép')]).toBe(2);
  });

  it('tổng hợp tổ đội có cột Tỷ trọng điểm (%) 60 và 40, tổ chỉ đếm số tờ để trống', async () => {
    const team = (name, kpi, extra = {}) =>
      staffSection({ key: name, name, memberNames: ['An'], stats: { decls: 1, kpi }, ...extra });
    const { rows } = await readSheet(
      await generateAllTeamReport({
        teamList: [team('T1', 3), team('T2', 2), team('T3', 9, { countOnly: true })],
        summary: {},
        range: RANGE,
        rules: RULES,
      }),
    );
    const { header, body } = tableAfter(rows, '2. ');
    const at = header.indexOf('Tỷ trọng điểm (%)');
    expect(header[at - 1]).toBe('Điểm KPI');
    expect(body.map((row) => row[at])).toEqual([60, 40, '']);
    expect(header[header.indexOf('Số GP') + 1]).toBe('Tờ khai có giấy phép');
  });

  it('cột nằm ngoài lưới 13 cột của hai file tổng hợp vẫn có độ rộng đọc được', async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      (await generateAllStaffReport({ staffList: [staffSection()], summary: {}, range: RANGE, rules: RULES })).buffer,
    );
    const sheet = workbook.worksheets[0];
    expect(sheet.getColumn(14).width).toBeGreaterThanOrEqual(18);
    expect(sheet.getColumn(15).width).toBeGreaterThanOrEqual(18);
    expect(sheet.getColumn(1).width).toBe(6);
  });

  it('file một nhân viên chỉ đếm số tờ có dòng phụ đề giải thích', async () => {
    const { rows } = await readSheet(
      await generateStaffReport({
        staff: staffSection({ countOnly: true }),
        range: RANGE,
        rules: RULES,
      }),
    );
    expect(rows.some((row) => row[0] === 'Chỉ đếm số tờ, không tính điểm')).toBe(true);
    const normal = await readSheet(await generateStaffReport({ staff: staffSection(), range: RANGE, rules: RULES }));
    expect(normal.rows.some((row) => row[0] === 'Chỉ đếm số tờ, không tính điểm')).toBe(false);
  });

  it('file một tổ đội chỉ đếm số tờ có dòng phụ đề giải thích', async () => {
    const { rows } = await readSheet(
      await generateTeamReport({
        team: staffSection({ name: 'To 1', memberNames: ['An'], countOnly: true }),
        range: RANGE,
        rules: RULES,
      }),
    );
    expect(rows.some((row) => row[0] === 'Chỉ đếm số tờ, không tính điểm')).toBe(true);
  });

  it('hai file tổng hợp ghi chú "Chỉ đếm số tờ, không tính điểm" ở cột Ghi chú cuối bảng', async () => {
    const staff = await readSheet(
      await generateAllStaffReport({
        staffList: [staffSection({ key: 'an' }), staffSection({ key: 'binh', name: 'Binh', countOnly: true })],
        summary: {},
        range: RANGE,
        rules: RULES,
      }),
    );
    const staffTable = tableAfter(staff.rows, '2. ');
    expect(staffTable.header.at(-1)).toBe('Ghi chú');
    expect(staffTable.body.map((row) => row[staffTable.header.length - 1])).toEqual(['', 'Chỉ đếm số tờ, không tính điểm']);

    const teams = await readSheet(
      await generateAllTeamReport({
        teamList: [staffSection({ key: 'T1', name: 'T1' }), staffSection({ key: 'T2', name: 'T2', countOnly: true })],
        summary: {},
        range: RANGE,
        rules: RULES,
      }),
    );
    const teamTable = tableAfter(teams.rows, '2. ');
    expect(teamTable.header.at(-1)).toBe('Ghi chú');
    expect(teamTable.body.map((row) => row[teamTable.header.length - 1])).toEqual(['', 'Chỉ đếm số tờ, không tính điểm']);
  });
});
