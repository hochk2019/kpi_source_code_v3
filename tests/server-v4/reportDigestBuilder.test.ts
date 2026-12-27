import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

import { buildReportDigestWorkbook, digestInputFromView } from '../../server-v4/src/modules/report-delivery/reportDigestBuilder.ts';

const range = { from: '2026-11-01', to: '2026-11-30' };

async function openWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  return workbook;
}

describe('reportDigestBuilder', () => {
  it('dùng số liệu báo cáo và mở được cả bốn trang đã trình bày, kể cả khi các nhóm không cộng về tổng', async () => {
    const input = digestInputFromView('2026-11', range, {
      summary: {
        summary: { decls: 12, kpi: 34.5, import: 9, export: 3, companyCount: 4 },
        adjustments: { totalPoints: -2.5 },
        daily: [
          { date: '2026-11-01', decls: 7, kpi: 20 },
          { date: '2026-11-02', decls: 0, kpi: 0 },
        ],
        previous: { range: { from: '2026-10-01', to: '2026-10-30' }, summary: { decls: 0, kpi: 8 } },
      },
      staff: { items: [
        { key: '__unassigned_staff__', name: 'Chưa gán nhân viên', stats: { decls: 2, kpi: 0 } },
        { key: 'staff-a', name: 'Đặng Thu Hà', teamLabel: 'Tổ 1', stats: { decls: 7, kpi: 20, import: 5, export: 2 }, adjustmentMetrics: { totalPoints: -2.5 } },
        { key: 'staff-b', name: 'Nguyễn Văn An', countOnly: true, stats: { decls: 1, kpi: 0 } },
      ] },
      teams: { items: [{ key: 'team-1', name: 'Tổ 1', stats: { decls: 7, kpi: 20 } }] },
    });
    const digest = await buildReportDigestWorkbook(input);
    expect(digest.filename).toBe('bao-cao-kpi-2026-11.xlsx');
    expect(digest.overview).toEqual({
      decls: 12, kpi: 34.5, imports: 9, exports: 3, unassignedDecls: 2,
      previous: { range: { from: '2026-10-01', to: '2026-10-30' }, decls: 0, kpi: 8 },
    });

    const workbook = await openWorkbook(digest.buffer);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(['Tổng hợp', 'Nhân viên', 'Tổ đội', 'Theo ngày']);
    const summary = workbook.getWorksheet('Tổng hợp')!;
    expect(summary.getCell('B3').value).toContain('01/11/2026 – 30/11/2026');
    expect(['B7', 'D7', 'F7', 'H7'].map((address) => summary.getCell(address).value)).toEqual([12, 34.5, 9, 3]);
    expect(summary.getCell('B7').font.bold).toBe(true);
    expect(summary.getCell('B7').fill.type).toBe('pattern');
    expect(summary.getCell('H16').value).toBeNull();
    expect(summary.getCell('H17').value).toBe(3.3125);

    const staff = workbook.getWorksheet('Nhân viên')!;
    expect(staff.views[0]).toMatchObject({ state: 'frozen', ySplit: 6, showGridLines: false });
    expect(staff.autoFilter).toBe('B6:J9');
    expect(staff.getCell('B7').value).toBe(1);
    expect(staff.getCell('C7').value).toBe('Đặng Thu Hà');
    expect(staff.getCell('E7').value).toBe(7);
    expect(staff.getCell('H7').value).toBe(20);
    expect(staff.getCell('I7').value).toBe(-2.5);
    expect(staff.getCell('B8').value).toBeNull();
    expect(staff.getCell('B9').value).toBeNull();
    expect(staff.getCell('J8').value).toBe('Chưa gán nhân viên');
    expect(staff.getCell('J9').value).toBe('Chỉ đếm tờ khai');
    expect(workbook.getWorksheet('Tổ đội')!.getCell('C7').value).toBe('Tổ 1');

    const daily = workbook.getWorksheet('Theo ngày')!;
    expect(daily.getCell('B7').value).toEqual(new Date('2026-11-01T00:00:00.000Z'));
    expect(daily.getCell('B7').numFmt).toBe('dd/mm/yyyy');
    expect(daily.getCell('C8').value).toBe(0);
    expect(daily.conditionalFormattings[0]).toMatchObject({ ref: 'C7:C8', rules: [{ type: 'dataBar' }] });
  });

  it('tách số 0 với số chưa có và hiển thị trang chi tiết trống', async () => {
    const digest = await buildReportDigestWorkbook({ periodKey: '2026-11', range, summary: { decls: 0, kpi: 0 }, staff: [] });
    const workbook = await openWorkbook(digest.buffer);
    const summary = workbook.getWorksheet('Tổng hợp')!;
    expect(summary.getCell('B7').value).toBe(0);
    expect(summary.getCell('F7').value).toBe('—');
    expect(summary.getCell('B16').value).toContain('Chưa có số liệu');
    for (const name of ['Nhân viên', 'Tổ đội', 'Theo ngày']) {
      expect(workbook.getWorksheet(name)!.getCell('B7').value).toContain('Không có dữ liệu');
    }
  });
});
