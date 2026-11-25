// reportExport/clientFileExport.js
// Xuất file ngay trên trình duyệt từ dữ liệu đang hiển thị (Excel/CSV) và in/lưu PDF qua hộp thoại in.
// Bảng đầu vào: { columns: [{ header, type }], rows: unknown[][] } (xem reportViewerExportModel.js).

import { loadXlsx } from "../loadXlsx.js";
import { triggerDownload } from "./core.js";

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const REPORT_PRINT_CLASS = "kpi-report-printing";
export const SUMMARY_SHEET_NAME = "Tổng hợp";
export const DETAIL_SHEET_NAME = "Chi tiết";

const NUMBER_FORMATS = { int: "#,##0", decimal: "#,##0.00", date: "dd/mm/yyyy" };
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;

/** "dd/mm/yyyy" → số ngày Excel (không lệch múi giờ); null nếu không phải ngày hợp lệ. */
export function toExcelDateSerial(display) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(display ?? "").trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const utc = Date.UTC(Number(match[3]), month - 1, day);
  const check = new Date(utc);
  if (check.getUTCDate() !== day || check.getUTCMonth() !== month - 1) return null;
  return Math.round((utc - EXCEL_EPOCH_UTC) / DAY_MS);
}

function toCell(value, type) {
  if (type === "date") {
    const serial = toExcelDateSerial(value);
    return serial === null
      ? { t: "s", v: String(value ?? "") }
      : { t: "n", v: serial, z: NUMBER_FORMATS.date };
  }
  if (type === "int" || type === "decimal") {
    return { t: "n", v: Number(value) || 0, z: NUMBER_FORMATS[type] };
  }
  return { t: "s", v: String(value ?? "") };
}

function columnWidth(column, rows, index) {
  const sample = rows.slice(0, 500);
  const longest = sample.reduce((max, row) => Math.max(max, String(row[index] ?? "").length), 0);
  return Math.min(48, Math.max(8, column.header.length, longest) + 2);
}

function buildSheet(xlsx, table) {
  const sheet = xlsx.utils.aoa_to_sheet([table.columns.map((col) => col.header)]);
  table.rows.forEach((row, r) => {
    table.columns.forEach((col, c) => {
      sheet[xlsx.utils.encode_cell({ r: r + 1, c })] = toCell(row[c], col.type);
    });
  });
  const ref = xlsx.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: table.rows.length, c: Math.max(0, table.columns.length - 1) },
  });
  sheet["!ref"] = ref;
  sheet["!autofilter"] = { ref };
  sheet["!cols"] = table.columns.map((col, c) => ({ wch: columnWidth(col, table.rows, c) }));
  return sheet;
}

/** Sheet "Tổng hợp" luôn có; sheet "Chi tiết" khi dữ liệu có dòng tờ khai. */
export function buildReportWorkbook(xlsx, dataset) {
  const workbook = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook, buildSheet(xlsx, dataset.summary), SUMMARY_SHEET_NAME);
  if (dataset.detail?.rows?.length) {
    xlsx.utils.book_append_sheet(workbook, buildSheet(xlsx, dataset.detail), DETAIL_SHEET_NAME);
  }
  return workbook;
}

export async function downloadReportXlsx(dataset, fileName, { xlsxLoader = loadXlsx, download = triggerDownload } = {}) {
  const xlsx = await xlsxLoader();
  const data = xlsx.write(buildReportWorkbook(xlsx, dataset), { bookType: "xlsx", type: "array", compression: true });
  download(new Blob([data], { type: XLSX_MIME }), fileName);
}

function escapeCsvCell(value, type) {
  let text = value === null || value === undefined ? "" : String(value);
  // Chặn CSV injection: ô chữ bắt đầu bằng = + - @ không được Excel hiểu là công thức.
  if (type === "text" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV UTF-8 có BOM (Excel mở đúng tiếng Việt), phân tách bằng dấu phẩy, xuống dòng CRLF. */
export function buildReportCsv(table) {
  const header = table.columns.map((col) => escapeCsvCell(col.header, "text")).join(",");
  const body = table.rows.map((row) => table.columns.map((col, c) => escapeCsvCell(row[c], col.type)).join(","));
  return `\uFEFF${[header, ...body].join("\r\n")}\r\n`;
}

/** CSV chỉ chứa một bảng nên dùng bảng "Tổng hợp". */
export function downloadReportCsv(dataset, fileName, { download = triggerDownload } = {}) {
  download(new Blob([buildReportCsv(dataset.summary)], { type: "text/csv;charset=utf-8" }), fileName);
}

/**
 * Mở hộp thoại in. Trong lúc in, `<html>` có class REPORT_PRINT_CLASS để print.css chỉ in vùng
 * `[data-report-print-root]`; tiêu đề tài liệu = tên file PDF gợi ý. Khôi phục khi `afterprint`.
 */
export function printReport(title, { win = window } = {}) {
  const doc = win.document;
  const previousTitle = doc.title;
  const restore = () => {
    doc.documentElement.classList.remove(REPORT_PRINT_CLASS);
    doc.title = previousTitle;
    win.removeEventListener("afterprint", restore);
  };
  doc.documentElement.classList.add(REPORT_PRINT_CLASS);
  doc.title = title;
  win.addEventListener("afterprint", restore);
  try {
    win.print();
  } catch (error) {
    restore();
    throw error;
  }
}
