// Dữ liệu cho nút "Xuất báo cáo" ở đầu trang Báo cáo KPI (cng-p37).
// Bảng = { columns: [{ header, type }], rows: unknown[][] }, type: text | int | decimal | date.
// Ngày giữ dạng chuỗi dd/mm/yyyy; bộ ghi Excel đổi sang ô ngày thật.
import { formatDisplayDate } from "../../../packages/domain/src/format.js";

export const REPORT_EXPORT_EMPTY_MESSAGE = "Không có dữ liệu để xuất";
const LOADING_MESSAGE = "Đang tải dữ liệu báo cáo, vui lòng chờ.";
const ERROR_PREFIX = "Không thể xuất khi dữ liệu báo cáo lỗi tải";

// Cột tùy chọn theo "Cột báo cáo" trên trang (columnVisibility[key] === false thì ẩn).
const OPTIONAL_SUMMARY_COLUMNS = [
  { key: "items", header: "Mục hàng", type: "int", pick: (item) => item.stats?.items },
  { key: "licenses", header: "Số GP", type: "int", pick: (item) => item.stats?.licenses },
  { key: "co", header: "Tờ khai C/O", type: "int", pick: (item) => item.stats?.co },
  { key: "coLines", header: "Dòng C/O", type: "int", pick: (item) => item.stats?.coLines },
  { key: "licenseCodes", header: "Mã giấy phép", type: "text", pick: (item) => item.licenseSummary },
];

const OPTIONAL_DETAIL_COLUMNS = [
  { key: "items", header: "Mục hàng", type: "int", pick: (row) => row.num_items },
  { key: "licenses", header: "Số GP", type: "int", pick: (row) => row.licenses },
  { key: "co", header: "C/O", type: "text", pick: (row) => (row.hasCO ? "Có" : "Không") },
  { key: "coLines", header: "Dòng C/O", type: "int", pick: (row) => row.coLineCount },
  { key: "licenseCodes", header: "Mã giấy phép", type: "text", pick: (row) => row.licenseSummary },
];

function toText(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function toNumber(value, type) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return type === "decimal" ? Math.round(num * 100) / 100 : num;
}

function toValue(value, type) {
  return type === "int" || type === "decimal" ? toNumber(value, type) : toText(value);
}

function buildTable(columns, sources) {
  return {
    columns: columns.map(({ header, type }) => ({ header, type })),
    rows: sources.map((source) => columns.map((col) => toValue(col.pick(source), col.type))),
  };
}

function visibleOptional(columns, columnVisibility = {}) {
  return columns.filter((col) => columnVisibility?.[col.key] !== false);
}

function buildSummaryTable(scope, items, columnVisibility) {
  const nameColumns =
    scope === "team"
      ? [{ header: "Tổ đội", type: "text", pick: (item) => item.name }]
      : [
          { header: "Nhân viên", type: "text", pick: (item) => item.name },
          { header: "Tổ đội", type: "text", pick: (item) => item.teamLabel },
        ];
  return buildTable(
    [
      ...nameColumns,
      { header: "Tờ khai", type: "int", pick: (item) => item.stats?.decls },
      { header: "Điểm KPI", type: "decimal", pick: (item) => item.stats?.kpi },
      { header: "Nhập", type: "int", pick: (item) => item.stats?.import },
      { header: "Xuất", type: "int", pick: (item) => item.stats?.export },
      ...visibleOptional(OPTIONAL_SUMMARY_COLUMNS, columnVisibility),
    ],
    items,
  );
}

function buildDetailTable(scope, items, columnVisibility) {
  const entries = items.flatMap((owner) =>
    (Array.isArray(owner?.rows) ? owner.rows : []).map((row) => ({
      row,
      staffName: toText(row?.nhan_vien) || (scope === "team" ? "" : toText(owner.name)),
      teamName: scope === "team" ? toText(owner.name) : toText(owner.teamLabel),
    })),
  );
  const fromRow = (pick) => (entry) => pick(entry.row || {});
  return buildTable(
    [
      {
        header: "Ngày",
        type: "date",
        pick: ({ row }) => formatDisplayDate(row?.date) || toText(row?.displayDate),
      },
      { header: "Số tờ khai", type: "text", pick: ({ row }) => row?.so_tk },
      { header: "Nhân viên", type: "text", pick: (entry) => entry.staffName },
      { header: "Tổ đội", type: "text", pick: (entry) => entry.teamName },
      { header: "Loại hình", type: "text", pick: ({ row }) => row?.loai_hinh },
      { header: "Nhập/Xuất", type: "text", pick: ({ row }) => (row?.isExport ? "Xuất" : "Nhập") },
      ...visibleOptional(OPTIONAL_DETAIL_COLUMNS, columnVisibility).map((col) => ({
        ...col,
        pick: fromRow(col.pick),
      })),
      { header: "Điểm KPI", type: "decimal", pick: ({ row }) => row?.kpi },
      { header: "MST", type: "text", pick: ({ row }) => row?.mst },
      { header: "Công ty", type: "text", pick: ({ row }) => row?.cong_ty },
    ],
    entries,
  );
}

/**
 * Dữ liệu đang hiển thị theo bộ lọc: kỳ (report.range), phạm vi nhân viên/tổ đội,
 * nhân viên/tổ đội đang chọn (activeStaff/activeTeam) và các cột đang bật.
 */
export function buildReportExportDataset({
  report = null,
  scope = "staff",
  staffList = [],
  teamList = [],
  activeStaff = null,
  activeTeam = null,
  columnVisibility = {},
} = {}) {
  const isTeam = scope === "team";
  const active = isTeam ? activeTeam : activeStaff;
  const list = isTeam ? teamList : staffList;
  const items = (active ? [active] : Array.isArray(list) ? list : []).filter(Boolean);

  return {
    range: { from: toText(report?.range?.from), to: toText(report?.range?.to) },
    summary: buildSummaryTable(scope, items, columnVisibility),
    detail: buildDetailTable(scope, items, columnVisibility),
  };
}

function toFileDatePart(value) {
  const display = formatDisplayDate(value);
  return /^\d{2}\/\d{2}\/\d{4}$/.test(display) ? display.replace(/\//g, "-") : "";
}

/** `bao-cao-kpi-<tu-ngay>-<den-ngay>.<ext>`, ngày dd-mm-yyyy; kỳ "Tất cả" → `bao-cao-kpi-tat-ca.<ext>`. */
export function buildReportExportFileName(range, ext) {
  const from = toFileDatePart(range?.from);
  const to = toFileDatePart(range?.to);
  if (!from && !to) return `bao-cao-kpi-tat-ca.${ext}`;
  return `bao-cao-kpi-${from || "dau-ky"}-${to || "hien-tai"}.${ext}`;
}

/** Dòng mô tả kỳ + phạm vi, in ở đầu bản PDF. */
export function describeReportExportScope({ range = null, scope = "staff", activeStaff = null, activeTeam = null } = {}) {
  const from = formatDisplayDate(range?.from);
  const to = formatDisplayDate(range?.to);
  const period = from || to ? `Kỳ báo cáo: ${from || "…"} – ${to || "…"}` : "Kỳ báo cáo: toàn bộ thời gian";
  let target = activeStaff?.name ? `Nhân viên: ${activeStaff.name}` : "Tất cả nhân viên";
  if (scope === "team") {
    target = activeTeam?.name ? `Tổ đội: ${activeTeam.name}` : "Tất cả tổ đội";
  }
  return `${period} · ${target}`;
}

/** Lý do khóa các mục xuất ("" = được xuất). */
export function resolveReportExportBlockReason({
  reportLoading = false,
  reportError = "",
  summary = {},
  dataset = null,
} = {}) {
  const hasData = Number(summary?.decls || 0) > 0 && (dataset?.summary?.rows?.length || 0) > 0;
  const error = toText(reportError);
  if (error) return `${ERROR_PREFIX}: ${error}`;
  if (reportLoading && !hasData) return LOADING_MESSAGE;
  if (!hasData) return REPORT_EXPORT_EMPTY_MESSAGE;
  return "";
}
