import ExcelJS from 'exceljs';

import type { ReportDigestInput, ReportDigestStaffRow } from './reportDigestBuilder.js';

const NAVY = 'FF112A40';
const INK = 'FF1C3145';
const MUTED = 'FF52687B';
const BLUE = 'FF247898';
const PALE_BLUE = 'FFE9F4F8';
const BAR_BLUE = 'FFA8D7E3';
const GOLD = 'FFEAB54E';
const PALE_GOLD = 'FFFFF2D6';
const WHITE = 'FFFFFFFF';
const STRIPE = 'FFF3F7FA';
const RULE = 'FFD8E3EA';
const FONT = 'Calibri';
const COUNT = '#,##0';
const POINTS = '#,##0.0#';
const PERCENT = '+0.0%;-0.0%;0.0%';
const DATE = 'dd/mm/yyyy';
const HEADER_ROW = 6;
const DATA_ROW = HEADER_ROW + 1;
const MISSING = '—';

type CellContent = ExcelJS.CellValue;
type StyledCell = Pick<ExcelJS.Style, 'font' | 'alignment'> & Partial<Pick<ExcelJS.Style, 'fill' | 'border'>>;

function background(argb: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function band(color: string, ink: string, size: number, bold = false): StyledCell {
  return {
    font: { name: FONT, size, bold, color: { argb: ink } },
    alignment: { vertical: 'middle', indent: 1, wrapText: true },
    fill: background(color),
  };
}

function wideCell(sheet: ExcelJS.Worksheet, address: string, value: CellContent, style: StyledCell): ExcelJS.Cell {
  sheet.mergeCells(address);
  const cell = sheet.getCell(address.split(':')[0]!);
  cell.value = value;
  Object.assign(cell.style, style);
  return cell;
}

function dateLabel(iso: string): string {
  const [year, month, day] = iso.split('-');
  return year && month && day ? `${day}/${month}/${year}` : MISSING;
}

function periodLabel(range: ReportDigestInput['range']): string {
  return `${dateLabel(range.from)} – ${dateLabel(range.to)}`;
}

function initSheet(
  workbook: ExcelJS.Workbook,
  name: string,
  title: string,
  lastColumn: string,
  widths: number[],
  input: ReportDigestInput,
  tabColor: string,
): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name, { properties: { tabColor: { argb: tabColor } } });
  sheet.columns = [2.5, ...widths].map((width) => ({ width }));
  sheet.views = [{ state: 'normal', showGridLines: false }];
  sheet.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  wideCell(sheet, `B2:${lastColumn}2`, title, band(NAVY, WHITE, 21, true));
  wideCell(sheet, `B3:${lastColumn}3`, `Kỳ ${input.periodKey}  |  ${periodLabel(input.range)}`, band(PALE_GOLD, INK, 11, true));
  sheet.getRow(2).height = 38;
  sheet.getRow(3).height = 24;
  return sheet;
}

function metric(
  sheet: ExcelJS.Worksheet,
  row: number,
  span: string,
  label: string,
  value: number | undefined,
  numFmt: string,
  color: string,
  valueSize: number,
): void {
  const [from, to] = span.split(':');
  wideCell(sheet, `${from}${row}:${to}${row}`, label, band(color, INK, 11, true));
  const cell = wideCell(sheet, `${from}${row + 1}:${to}${row + 1}`, value ?? MISSING, band(color, NAVY, valueSize, true));
  cell.numFmt = numFmt;
}

function note(sheet: ExcelJS.Worksheet, address: string, label: string): void {
  const cell = wideCell(sheet, address, label, band(STRIPE, MUTED, 10));
  sheet.getRow(Number(cell.row)).height = 28;
}

function comparisonSheetSection(sheet: ExcelJS.Worksheet, input: ReportDigestInput): void {
  wideCell(sheet, 'B13:I13', 'SO VỚI KỲ TRƯỚC', band(NAVY, WHITE, 11, true));
  sheet.getRow(13).height = 23;
  if (!input.previous) {
    note(sheet, 'B16:I16', 'Chưa có số liệu kỳ trước để so sánh.');
    return;
  }
  note(sheet, 'B14:I14', `Khoảng so sánh ${periodLabel(input.previous.range)}. Tỷ lệ thay đổi chỉ tính khi kỳ trước lớn hơn 0.`);
  const columns = [['B:C', 'Chỉ số'], ['D:E', 'Kỳ này'], ['F:F', 'Kỳ trước'], ['G:G', 'Chênh lệch'], ['H:I', 'Thay đổi (%)']] as const;
  const comparisons = [
    ['Tờ khai', input.summary.decls, input.previous.decls, COUNT],
    ['Điểm KPI', input.summary.kpi, input.previous.kpi, POINTS],
  ] as const;
  for (const [span, label] of columns) {
    comparisonCell(sheet, span, 15, label, band(PALE_BLUE, INK, 10, true));
  }
  comparisons.forEach(([label, current, previous, format], index) => {
    const row = 16 + index;
    const values = [label, current, previous, current - previous, previous > 0 ? (current - previous) / previous : null];
    const formats = [undefined, format, format, format, PERCENT];
    columns.forEach(([span], column) => {
      const style = band(index % 2 ? STRIPE : WHITE, INK, 11, column === 1);
      style.alignment.horizontal = column === 0 ? 'left' : 'right';
      const cell = comparisonCell(sheet, span, row, values[column] ?? null, style);
      cell.numFmt = formats[column] ?? 'General';
    });
    sheet.getRow(row).height = 25;
  });
  sheet.getRow(15).height = 25;
}

function comparisonCell(sheet: ExcelJS.Worksheet, span: string, row: number, value: CellContent, style: StyledCell): ExcelJS.Cell {
  const [from, to] = span.split(':');
  if (from !== to) return wideCell(sheet, `${from}${row}:${to}${row}`, value, style);
  const cell = sheet.getCell(`${from}${row}`);
  cell.value = value;
  cell.style = style;
  return cell;
}

function addOverview(workbook: ExcelJS.Workbook, input: ReportDigestInput): void {
  const sheet = initSheet(workbook, 'Tổng hợp', 'GOLDEN LOGISTICS  |  BÁO CÁO KPI', 'I', [15, 15, 15, 15, 16, 16, 15, 15], input, GOLD);
  const { decls, kpi, imports, exports, unassignedDecls, companyCount, adjustmentPoints } = input.summary;
  metric(sheet, 6, 'B:C', 'TỔNG TỜ KHAI', decls, COUNT, PALE_BLUE, 25);
  metric(sheet, 6, 'D:E', 'ĐIỂM KPI', kpi, POINTS, PALE_GOLD, 25);
  metric(sheet, 6, 'F:G', 'TỜ NHẬP', imports, COUNT, PALE_BLUE, 25);
  metric(sheet, 6, 'H:I', 'TỜ XUẤT', exports, COUNT, PALE_BLUE, 25);
  sheet.getRow(6).height = 23;
  sheet.getRow(7).height = 42;

  metric(sheet, 10, 'B:C', 'Doanh nghiệp', companyCount, COUNT, STRIPE, 16);
  metric(sheet, 10, 'D:E', 'Tờ chưa gán nhân viên', unassignedDecls, COUNT, unassignedDecls ? PALE_GOLD : STRIPE, 16);
  metric(sheet, 10, 'F:G', 'Điểm cộng trừ', adjustmentPoints, POINTS, STRIPE, 16);
  metric(sheet, 10, 'H:I', 'Ngày có tờ khai', input.daily?.filter((day) => day.decls > 0).length, COUNT, STRIPE, 16);
  sheet.getRow(10).height = 25;
  sheet.getRow(11).height = 30;
  comparisonSheetSection(sheet, input);

  wideCell(sheet, 'B19:I19', 'TRA CỨU CHI TIẾT', band(NAVY, WHITE, 11, true));
  const links = [['B20:C20', 'Nhân viên'], ['D20:E20', 'Tổ đội'], ['F20:I20', 'Theo ngày']] as const;
  for (const [address, name] of links) {
    const link = { formula: `HYPERLINK("#'${name}'!B2","${name}")`, result: name };
    const cell = wideCell(sheet, address, link, band(PALE_BLUE, NAVY, 12, true));
    cell.font = { ...cell.font, underline: true };
  }
  sheet.getRow(19).height = 23;
  sheet.getRow(20).height = 29;
  note(sheet, 'B22:I22', 'Số liệu từ Báo cáo KPI theo khoảng ngày ghi trên tệp. Dấu — biểu thị chỉ số chưa có số liệu.');
  sheet.pageSetup.printArea = 'B2:I22';
}

type Column = { label: string; width: number; numFmt?: string };
const METRIC_COLUMNS: Column[] = [
  { label: 'Số tờ khai', width: 14, numFmt: COUNT },
  { label: 'Tờ nhập', width: 13, numFmt: COUNT },
  { label: 'Tờ xuất', width: 13, numFmt: COUNT },
  { label: 'Điểm KPI', width: 15, numFmt: POINTS },
  { label: 'Điểm cộng trừ', width: 19, numFmt: POINTS },
];

function writeTable(sheet: ExcelJS.Worksheet, lastColumn: string, columns: Column[], rows: CellContent[][]): void {
  columns.forEach((column, index) => {
    const cell = sheet.getRow(HEADER_ROW).getCell(index + 2);
    cell.value = column.label;
    cell.style = band(NAVY, WHITE, 11, true);
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  sheet.getRow(HEADER_ROW).height = 27;
  if (!rows.length) {
    note(sheet, `B${DATA_ROW}:${lastColumn}${DATA_ROW}`, 'Không có dữ liệu trong kỳ.');
  }
  rows.forEach((values, index) => {
    const row = sheet.getRow(DATA_ROW + index);
    row.height = values.some((value) => typeof value === 'string' && value.length > 26) ? 34 : 23;
    columns.forEach((column, columnIndex) => {
      const cell = row.getCell(columnIndex + 2);
      const value = values[columnIndex] ?? null;
      cell.value = value;
      cell.style = band(index % 2 ? STRIPE : WHITE, INK, 11);
      cell.border = { bottom: { style: 'hair', color: { argb: RULE } } };
      cell.numFmt = column.numFmt ?? 'General';
      if (column.numFmt) cell.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
    });
  });
  sheet.autoFilter = `B${HEADER_ROW}:${lastColumn}${HEADER_ROW + rows.length}`;
  sheet.views = [{ state: 'frozen', ySplit: HEADER_ROW, showGridLines: false, topLeftCell: `A${DATA_ROW}` }];
  sheet.pageSetup.printTitlesRow = `${HEADER_ROW}:${HEADER_ROW}`;
  sheet.pageSetup.printArea = `B2:${lastColumn}${Math.max(DATA_ROW, HEADER_ROW + rows.length)}`;
}

function addRanking(workbook: ExcelJS.Workbook, input: ReportDigestInput, staff: boolean): void {
  const name = staff ? 'Nhân viên' : 'Tổ đội';
  const unassigned = staff ? 'Chưa gán nhân viên' : 'Chưa gán tổ đội';
  const columns = [
    { label: 'Hạng', width: 9, numFmt: COUNT }, { label: name, width: 32 },
    ...(staff ? [{ label: 'Tổ đội', width: 26 }] : []),
    ...METRIC_COLUMNS, { label: 'Ghi chú', width: 25 },
  ];
  const lastColumn = staff ? 'J' : 'I';
  const sheet = initSheet(workbook, name, `KPI THEO ${name.toLocaleUpperCase('vi-VN')}`, lastColumn, columns.map((column) => column.width), input, NAVY);
  note(sheet, `B5:${lastColumn}5`, 'Xếp hạng theo điểm KPI. Các dòng chưa gán và chỉ đếm tờ khai được giữ để đối chiếu.');
  const entries = (staff ? input.staff : input.teams) ?? [];
  const isRanked = (row: ReportDigestStaffRow): boolean => !row.unassigned && !row.countOnly;
  const ordered = [...entries.filter(isRanked), ...entries.filter((row) => !isRanked(row))];
  let rank = 0;
  const rows = ordered.map((row) => [
    isRanked(row) ? ++rank : null,
    row.name,
    ...(staff ? [row.team || MISSING] : []),
    row.decls,
    row.imports ?? MISSING,
    row.exports ?? MISSING,
    row.kpi,
    row.adjustmentPoints ?? MISSING,
    row.unassigned ? unassigned : row.countOnly ? 'Chỉ đếm tờ khai' : null,
  ]);
  writeTable(sheet, lastColumn, columns, rows);
}

function addDaily(workbook: ExcelJS.Workbook, input: ReportDigestInput): void {
  const columns = [
    { label: 'Ngày', width: 18, numFmt: DATE },
    { label: 'Số tờ khai', width: 25, numFmt: COUNT },
    { label: 'Điểm KPI theo ngày', width: 24, numFmt: POINTS },
  ];
  const sheet = initSheet(workbook, 'Theo ngày', 'KHỐI LƯỢNG THEO NGÀY', 'D', columns.map((column) => column.width), input, BLUE);
  note(sheet, 'B5:D5', 'Gồm tờ khai và dịch vụ có ngày. Phiếu theo tháng chỉ cộng vào tổng kỳ.');
  const rows = (input.daily ?? []).map((day) => [new Date(`${day.date}T00:00:00.000Z`), day.decls, day.kpi]);
  writeTable(sheet, 'D', columns, rows);
  if (rows.length > 0) {
    const rule: ExcelJS.DataBarRuleType & { color: { argb: string } } = {
      type: 'dataBar', priority: 1, showValue: true, gradient: false, color: { argb: BAR_BLUE },
      cfvo: [{ type: 'num', value: 0 }, { type: 'max' }],
    };
    sheet.addConditionalFormatting({ ref: `C${DATA_ROW}:C${HEADER_ROW + rows.length}`, rules: [rule] });
  }
}

export function createReportDigestWorkbook(input: ReportDigestInput): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Golden Logistics';
  workbook.title = `Báo cáo KPI ${input.periodKey}`;
  workbook.views = [{ x: 0, y: 0, width: 19200, height: 10920, firstSheet: 0, activeTab: 0, visibility: 'visible' }];
  addOverview(workbook, input);
  addRanking(workbook, input, true);
  addRanking(workbook, input, false);
  addDaily(workbook, input);
  return workbook;
}
