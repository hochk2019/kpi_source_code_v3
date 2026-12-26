import ExcelJS from 'exceljs';

export type ReportDigestStaffRow = {
  name: string;
  decls: number;
  kpi: number;
};

export type ReportDigestInput = {
  periodKey: string;
  range: { from: string; to: string };
  summary: { decls: number; kpi: number };
  staff: ReportDigestStaffRow[];
};

export type ReportDigestWorkbook = {
  filename: string;
  buffer: Buffer;
  summaryText: string;
};

export async function buildReportDigestWorkbook(input: ReportDigestInput): Promise<ReportDigestWorkbook> {
  const workbook = new ExcelJS.Workbook();
  const summarySheet = workbook.addWorksheet('Tổng hợp');
  summarySheet.addRow(['Kỳ báo cáo', 'Từ ngày', 'Đến ngày', 'Số tờ khai', 'Điểm KPI']);
  summarySheet.addRow([
    input.periodKey,
    input.range.from,
    input.range.to,
    Number(input.summary.decls || 0),
    Number(input.summary.kpi || 0),
  ]);

  const staffSheet = workbook.addWorksheet('Nhân viên');
  staffSheet.addRow(['Nhân viên', 'Số tờ khai', 'Điểm KPI']);
  for (const row of input.staff) {
    staffSheet.addRow([row.name, Number(row.decls || 0), Number(row.kpi || 0)]);
  }

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    filename: `bao-cao-kpi-${input.periodKey}.xlsx`,
    buffer,
    summaryText: `${Number(input.summary.decls || 0)} tờ, ${Number(input.summary.kpi || 0)} điểm`,
  };
}

export function digestInputFromView(
  periodKey: string,
  range: { from: string; to: string },
  view: {
    summary?: { summary?: { decls?: unknown; kpi?: unknown } };
    staff?: { items?: Array<{ name?: unknown; stats?: { decls?: unknown; kpi?: unknown }; decls?: unknown; kpi?: unknown }> };
  },
): ReportDigestInput {
  const staffItems = Array.isArray(view.staff?.items) ? view.staff.items : [];
  return {
    periodKey,
    range,
    summary: {
      decls: Number(view.summary?.summary?.decls || 0),
      kpi: Number(view.summary?.summary?.kpi || 0),
    },
    staff: staffItems.map((item) => ({
      name: String(item.name || ''),
      decls: Number(item.stats?.decls ?? item.decls ?? 0),
      kpi: Number(item.stats?.kpi ?? item.kpi ?? 0),
    })),
  };
}
