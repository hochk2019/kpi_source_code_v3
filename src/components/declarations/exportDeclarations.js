// Xuất Excel danh sách tờ khai (design 7.7 bullet xuất + câu 7.8 tools).
// Đọc từng trang 200 với query hiện tại (kèm sort) cho tới hết; total lấy từ trang đang hiển thị
// nên vượt 20.000 thì báo câu giới hạn NGAY, không gọi lượt nào. File: to-khai-<from>-<to>.xlsx.
// Thuần logic, không React; điểm KPI tiêm qua pointForRow để trùng với cột Điểm trên bảng.
import * as XLSX from "xlsx";

import { BADGES, fillCopy, TOOLS } from "./declarationsCopy.js";
import { declRowView } from "./model/rowView.js";

export const EXPORT_PAGE_SIZE = 200;
export const EXPORT_ROW_LIMIT = 20000;

// Thứ tự cột theo design 7.7.
export const EXPORT_HEADERS = [
  "Ngày",
  "Số tờ khai",
  "MST",
  "Công ty",
  "Loại hình",
  "Nhập/Xuất",
  "Luồng",
  "Mục hàng",
  "Giấy phép",
  "Mã giấy phép",
  "C/O",
  "Nhân viên",
  "Tổ",
  "Đại lý",
  "Điểm",
  "Đã rà soát",
  "Về muộn",
  "Đối chiếu",
];

/** 20001 → "20.001" (kiểu Việt, dấu chấm) — tự implement cho khỏi lệ thuộc ICU. */
export function formatViNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export class ExportLimitError extends Error {
  constructor(total) {
    super(fillCopy(TOOLS.exportOverLimit, { total: formatViNumber(total) }));
    this.name = "ExportLimitError";
  }
}

export class ExportCountError extends Error {
  constructor(total, done) {
    super(fillCopy(TOOLS.exportCountShort, { total: formatViNumber(total), done: formatViNumber(done) }));
    this.name = "ExportCountError";
  }
}

export class ExportDuplicateError extends Error {
  constructor() {
    super(TOOLS.exportDuplicateRows);
    this.name = "ExportDuplicateError";
  }
}

function rowExportKey(row) {
  const key = row?.key;
  if (key) return String(key);
  const soTk = row?.so_tk ?? row?.declaration_no ?? "";
  const branch = row?.branch ?? row?.nhanh ?? "";
  return `${soTk}_${branch}`;
}

function assertUniqueExportRows(rows) {
  const seen = new Set();
  for (const row of rows) {
    const key = rowExportKey(row);
    if (seen.has(key)) throw new ExportDuplicateError();
    seen.add(key);
  }
}

function resolvePageTotal(result, fallback) {
  const total = Number(result?.total);
  return Number.isFinite(total) && total >= 0 ? total : fallback;
}

const yes = (flag) => (flag ? "Có" : "");

/** Một hàng server → 18 ô theo đúng thứ tự EXPORT_HEADERS. */
export function rowToExportCells(row, pointForRow = null, viewForRow = declRowView) {
  const view = viewForRow(row);
  const point = typeof pointForRow === "function" ? pointForRow(row) : view.points ?? "";
  const status = [];
  if (view.reconcileState === "stale") status.push(BADGES.stale);
  if (view.pendingLicenseCodes?.length) status.push("KPI tạm tính · Chờ xác nhận bên thuê cho mã " + view.pendingLicenseCodes.join(", "));
  return [
    view.dateLabel,
    view.numberFull,
    view.mst,
    view.company,
    view.typeCode,
    view.isExport ? "Xuất khẩu" : "Nhập khẩu",
    view.channelLabel,
    view.itemCount,
    view.licenseCount,
    view.licenseCodes.join(", "),
    view.coCount,
    view.staff,
    view.team,
    view.agency,
    point,
    yes(view.reviewed),
    yes(view.late),
    status.join(" · "),
  ];
}

export function buildExportWorkbook(rows, { pointForRow = null, viewForRow } = {}) {
  const aoa = [EXPORT_HEADERS, ...rows.map((row) => rowToExportCells(row, pointForRow, viewForRow))];
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Tờ khai");
  return workbook;
}

/** Biên kỳ xuất: ưu tiên from/to; chỉ có month thì dùng biên tháng. */
export function exportFileName(query = {}) {
  let from = typeof query.from === "string" ? query.from : "";
  let to = typeof query.to === "string" ? query.to : "";
  const month = typeof query.month === "string" && /^\d{4}-\d{2}$/.test(query.month) ? query.month : "";
  if ((!from || !to) && month) {
    const [year, mon] = month.split("-").map(Number);
    const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
    from = `${month}-01`;
    to = `${month}-${String(lastDay).padStart(2, "0")}`;
  }
  if (!from || !to) return "to-khai-tat-ca.xlsx";
  return `to-khai-${from}-${to}.xlsx`;
}

/**
 * Đọc hết các trang 200. total là tổng đã biết từ trang đang hiển thị —
 * vượt giới hạn thì ném ExportLimitError TRƯỚC khi gọi lượt nào (design: "without a row request").
 * fetchPage(params) → Promise<{rows, total}>; params gồm query gốc + page/size.
 */
export async function collectExportRows(fetchPage, query, totalHint, { onProgress } = {}) {
  const rows = [];
  let page = 1;
  let total = Number(totalHint) || 0;
  if (total > EXPORT_ROW_LIMIT) {
    throw new ExportLimitError(total);
  }
  for (;;) {
    const result = await fetchPage({ ...query, page, size: EXPORT_PAGE_SIZE });
    if (page === 1) {
      total = resolvePageTotal(result, total);
    }
    if (total > EXPORT_ROW_LIMIT) {
      throw new ExportLimitError(total);
    }
    const batch = Array.isArray(result?.rows) ? result.rows : [];
    rows.push(...batch);
    if (typeof onProgress === "function") {
      onProgress(fillCopy(TOOLS.exporting, { done: formatViNumber(Math.min(rows.length, total)), total: formatViNumber(total) }));
    }
    if (rows.length >= total || batch.length < EXPORT_PAGE_SIZE) break;
    page += 1;
  }
  assertUniqueExportRows(rows);
  if (rows.length !== total) {
    throw new ExportCountError(total, rows.length);
  }
  return rows;
}

/**
 * Chạy trọn một lượt xuất. writeFile(workbook, filename) tiêm vào —
 * bản thật dùng XLSX.writeFile (xem saveExportWorkbook), test bắt workbook để kiểm.
 */
export async function exportDeclarations({ fetchPage, query = {}, total = 0, pointForRow = null, viewForRow, onProgress, writeFile }) {
  const rows = await collectExportRows(fetchPage, query, total, { onProgress });
  const workbook = buildExportWorkbook(rows, { pointForRow, viewForRow });
  const writer = typeof writeFile === "function" ? writeFile : saveExportWorkbook;
  writer(workbook, exportFileName(query));
  return rows.length;
}

/** Bản thật của writeFile: tải xuống trong trình duyệt qua xlsx. */
export function saveExportWorkbook(workbook, filename) {
  XLSX.writeFile(workbook, filename);
}
