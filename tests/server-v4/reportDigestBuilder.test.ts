import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

import { buildReportDigestWorkbook } from '../../server-v4/src/modules/report-delivery/reportDigestBuilder.ts';

describe('reportDigestBuilder', () => {
  it('sinh XLSX mở lại được, đúng tên tệp và cột nhân viên', async () => {
    const digest = await buildReportDigestWorkbook({
      periodKey: '2026-11',
      range: { from: '2026-11-01', to: '2026-11-30' },
      summary: { decls: 12, kpi: 34.5 },
      staff: [
        { name: 'Đặng Thu Hà', decls: 7, kpi: 20 },
        { name: 'Nguyễn Văn An', decls: 5, kpi: 14.5 },
      ],
    });

    expect(digest.filename).toBe('bao-cao-kpi-2026-11.xlsx');
    expect(Buffer.isBuffer(digest.buffer)).toBe(true);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(digest.buffer);
    const staffSheet = workbook.getWorksheet('Nhân viên');
    expect(staffSheet).toBeTruthy();
    expect(staffSheet!.getRow(1).values).toEqual(expect.arrayContaining(['Nhân viên', 'Số tờ khai', 'Điểm KPI']));
    expect(staffSheet!.getRow(2).getCell(1).value).toBe('Đặng Thu Hà');
    expect(staffSheet!.getRow(2).getCell(2).value).toBe(7);
    expect(staffSheet!.getRow(2).getCell(3).value).toBe(20);

    const summarySheet = workbook.getWorksheet('Tổng hợp');
    expect(summarySheet).toBeTruthy();
    expect(String(summarySheet!.getRow(2).getCell(1).value)).toContain('2026-11');
  });
});
