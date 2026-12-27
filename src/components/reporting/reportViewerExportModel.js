// Dữ liệu cho nút "Xuất báo cáo" ở đầu trang Báo cáo KPI — dataset mới theo design 18.1
// (spec report-page-upgrade, E2): một workbook nhiều trang tính bám theo các view của trang.
// Bảng = { columns: [{ header, type }], rows: unknown[][] }, type: text | int | decimal | date.
// Ngày giữ dạng chuỗi dd/mm/yyyy; bộ ghi Excel đổi sang ô ngày thật.
// Hàm thuần: thời điểm xuất (`exportedAt` "dd/mm/yyyy hh:mm") là tham số.
import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { buildCompanyOverview } from "@/components/reporting/companies/companyOverviewModel.js";
import { buildRankMoves } from "@/components/reporting/overview/rankModel.js";
import { attachRanks, attachTeamAverage, buildStaffRows } from "@/components/reporting/staffViewModel.js";
import { buildTeamRows } from "@/components/reporting/teamsViewModel.js";
import { buildTrendTeamSeries } from "@/components/reporting/overview/overviewMath.js";

export const REPORT_EXPORT_EMPTY_MESSAGE = "Không có dữ liệu để xuất";
const LOADING_MESSAGE = "Đang tải dữ liệu báo cáo, vui lòng chờ.";
const ERROR_PREFIX = "Không thể xuất khi dữ liệu báo cáo lỗi tải";
const COUNT_ONLY_NOTE = "Chỉ đếm số tờ, không tính điểm";

// Cột tùy chọn theo "Cột báo cáo" trên trang (columnVisibility[key] === false thì ẩn).
// `pick` đọc stats thô của nhân viên/tổ trong read model rows:1 (tra theo key).
const OPTIONAL_SUMMARY_COLUMNS = [
  { key: "items", header: "Mục hàng", type: "int", pick: (stats) => stats?.items },
  { key: "licenses", header: "Số GP", type: "int", pick: (stats) => stats?.licenses },
  { key: "co", header: "Tờ khai C/O", type: "int", pick: (stats) => stats?.co },
  { key: "coLines", header: "Dòng C/O", type: "int", pick: (stats) => stats?.coLines },
  { key: "licenseCodes", header: "Mã giấy phép", type: "text", pick: (stats, raw) => firstText(raw?.licenseSummary, stats?.licenseSummary) },
];

const OPTIONAL_DETAIL_COLUMNS = [
  { key: "items", header: "Mục hàng", type: "int", pick: (row) => row.num_items },
  { key: "licenses", header: "Số GP", type: "int", pick: (row) => row.licenses },
  { key: "co", header: "C/O", type: "text", pick: (row) => (row.hasCO ? "Có" : "Không") },
  { key: "coLines", header: "Dòng C/O", type: "int", pick: (row) => row.coLineCount },
  { key: "licenseCodes", header: "Mã giấy phép", type: "text", pick: (row) => row.licenseSummary },
];

const WEEKDAY_NAMES = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

// view -> trang tính xuất CSV (design 18.1): overview/schedule về Tổng quan.
const CSV_VIEW_MAP = {
  overview: { slug: "tong-quan", sheet: "Tổng quan" },
  schedule: { slug: "tong-quan", sheet: "Tổng quan" },
  teams: { slug: "to-doi", sheet: "Theo tổ đội" },
  staff: { slug: "nhan-vien", sheet: "Theo nhân viên" },
  companies: { slug: "doanh-nghiep", sheet: "Theo doanh nghiệp" },
  adjustments: { slug: "diem-cong-tru", sheet: "Phiếu điểm" },
};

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

/** Giá trị ô có thể là chuỗi rỗng (ô cố ý trống) — khác với toValue ép số 0. */
function toCellValue(value, type) {
  if (value === "" || value === null || value === undefined) return "";
  return toValue(value, type);
}

function buildTable(columns, rows) {
  return {
    columns: columns.map(({ header, type }) => ({ header, type })),
    rows,
  };
}

function visibleOptional(columns, columnVisibility = {}) {
  return columns.filter((col) => columnVisibility?.[col.key] !== false);
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function percentChangeText(current, previous) {
  const cur = Number(current);
  const prev = Number(previous);
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return "";
  return round1(((cur - prev) / prev) * 100);
}

function weekdayOf(dateText) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateText || ""));
  if (!match) return "";
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))).getUTCDay();
  return WEEKDAY_NAMES[day] || "";
}

function monthLabel(value) {
  const text = toText(value);
  const monthOnly = text.match(/^(\d{4})-(\d{2})/);
  if (monthOnly) return `${monthOnly[2]}/${monthOnly[1]}`;
  return text;
}

function firstText(...candidates) {
  for (const candidate of candidates) {
    const value = toText(candidate);
    if (value) return value;
  }
  return "";
}

function indexByKey(list) {
  const map = new Map();
  for (const item of Array.isArray(list) ? list : []) {
    if (item?.key) map.set(item.key, item);
  }
  return map;
}

// ---- Tổng quan: 11 chỉ tiêu của dải số đầu trang, preface 4 dòng (design 18.1) ----

function buildOverviewSheet(report, exportedAt) {
  const summary = report?.summary && typeof report.summary === "object" ? report.summary : {};
  const adjustments = report?.adjustments && typeof report.adjustments === "object" ? report.adjustments : {};
  const companyInsights = report?.companyInsights && typeof report.companyInsights === "object" ? report.companyInsights : {};
  const previous = report?.previous?.summary && typeof report.previous.summary === "object" ? report.previous.summary : null;

  const changeRow = (label, value, prevValue) => [
    label,
    toCellValue(value, "decimal"),
    previous ? toCellValue(prevValue, "decimal") : "",
    previous ? percentChangeText(value, prevValue) : "",
  ];
  const plainRow = (label, value) => [label, toCellValue(value, "decimal"), "", ""];

  const rows = [
    changeRow("Tổng tờ khai", summary.decls, previous?.decls),
    plainRow("Tờ khai nhập", summary.import),
    plainRow("Tờ khai xuất", summary.export),
    changeRow("Điểm KPI", summary.kpi, previous?.kpi),
    plainRow("Điểm cộng trừ", adjustments.totalPoints),
    plainRow("Doanh nghiệp", summary.companyCount),
    plainRow("Doanh nghiệp mới", companyInsights.newCompanyCount),
    plainRow("Tờ khai có giấy phép", summary.licensedDecls),
    plainRow("Số giấy phép", summary.licenses),
    plainRow("Tờ khai có C/O", summary.co),
    plainRow("Dòng C/O", summary.coLines),
  ];

  const from = formatDisplayDate(report?.range?.from) || "…";
  const to = formatDisplayDate(report?.range?.to) || "…";
  const preface = [
    ["Báo cáo KPI"],
    ["Kỳ báo cáo", `${from} – ${to}`],
    ["Bộ quy tắc", toText(report?.rules?.name)],
    ["Xuất lúc", toText(exportedAt)],
  ];

  return {
    name: "Tổng quan",
    preface,
    table: buildTable(
      [
        { header: "Chỉ tiêu", type: "text" },
        { header: "Giá trị", type: "decimal" },
        { header: "Kỳ trước", type: "decimal" },
        { header: "Thay đổi (%)", type: "decimal" },
      ],
      rows,
    ),
  };
}

function buildInsightsSheet(insights) {
  const texts = (Array.isArray(insights) ? insights : []).map((item) => toText(item?.text)).filter(Boolean);
  return {
    name: "Nhận định",
    table: buildTable([{ header: "Nhận định trong kỳ", type: "text" }], texts.map((text) => [text])),
  };
}

// ---- Theo tổ đội: dòng từ teamRows của view; stats thô tra trong report theo key ----

function buildTeamsSheet(teamRows, report, columnVisibility) {
  const rawByKey = indexByKey(report?.teams?.list);
  const prevByKey = indexByKey(report?.previous?.teams);
  const rows = Array.isArray(teamRows) ? teamRows : [];
  const declTotal = rows.reduce((sum, row) => sum + (Number(row?.decls) || 0), 0);
  const optional = visibleOptional(OPTIONAL_SUMMARY_COLUMNS, columnVisibility);

  const columns = [
    { header: "Tổ đội", type: "text" },
    { header: "Nhân viên", type: "int" },
    { header: "Tờ khai", type: "int" },
    { header: "Điểm KPI", type: "decimal" },
    { header: "Điểm cộng trừ", type: "decimal" },
    { header: "Tổng điểm", type: "decimal" },
    { header: "Tỷ trọng điểm (%)", type: "decimal" },
    { header: "Tỷ trọng tờ khai (%)", type: "decimal" },
    { header: "Điểm kỳ trước", type: "decimal" },
    { header: "Thay đổi (%)", type: "decimal" },
    ...optional,
    { header: "Ghi chú", type: "text" },
  ];

  const tableRows = rows.map((row) => {
    const countOnly = row?.countOnly === true;
    const raw = rawByKey.get(row?.key);
    const prev = prevByKey.get(row?.key);
    const prevPoints = Number.isFinite(Number(prev?.kpi)) ? Number(prev.kpi) : "";
    const declShare = declTotal > 0 ? round1(((Number(row?.decls) || 0) / declTotal) * 100) : 0;
    const point = (value) => (countOnly ? "" : toCellValue(value, "decimal"));
    return [
      toText(row?.name),
      toCellValue(row?.members, "int"),
      toCellValue(row?.decls, "int"),
      point(row?.kpi),
      point(row?.adjust),
      point(row?.total),
      point(row?.share),
      toCellValue(declShare, "decimal"),
      countOnly ? "" : toCellValue(prevPoints, "decimal"),
      countOnly ? "" : toCellValue(Number.isFinite(row?.change) ? row.change : "", "decimal"),
      ...optional.map((col) => toCellValue(col.pick(raw?.stats || {}, raw), col.type)),
      countOnly ? COUNT_ONLY_NOTE : "",
    ];
  });

  return { name: "Theo tổ đội", table: buildTable(columns, tableRows) };
}

// ---- Theo nhân viên: dòng từ staffRows đã gắn hạng/move/vsTeam ----

function buildStaffSheet(staffRows, report, columnVisibility) {
  const rawByKey = indexByKey(report?.staff?.list);
  const rows = Array.isArray(staffRows) ? staffRows : [];
  const optional = visibleOptional(OPTIONAL_SUMMARY_COLUMNS, columnVisibility).filter((col) => col.key !== "items");

  const columns = [
    { header: "Hạng", type: "int" },
    { header: "Thay đổi hạng", type: "int" },
    { header: "Nhân viên", type: "text" },
    { header: "Tổ đội", type: "text" },
    { header: "Tờ khai", type: "int" },
    { header: "Mục hàng", type: "int" },
    { header: "Điểm KPI", type: "decimal" },
    { header: "Cộng trừ", type: "decimal" },
    { header: "Tổng điểm", type: "decimal" },
    { header: "Doanh nghiệp", type: "int" },
    { header: "So với trung bình tổ (%)", type: "decimal" },
    ...optional,
    { header: "Ghi chú", type: "text" },
  ];

  const tableRows = rows.map((row) => {
    const countOnly = row?.countOnly === true;
    const raw = rawByKey.get(row?.key);
    const point = (value) => (countOnly ? "" : toCellValue(value, "decimal"));
    return [
      countOnly || !Number.isFinite(row?.rank) ? "" : toCellValue(row.rank, "int"),
      Number.isFinite(row?.move) ? toCellValue(row.move, "int") : "",
      toText(row?.name),
      toText(row?.team),
      toCellValue(row?.decls, "int"),
      toCellValue(row?.items, "int"),
      point(row?.kpi),
      point(row?.adjust),
      point(row?.total),
      toCellValue(row?.companies, "int"),
      countOnly || !Number.isFinite(row?.vsTeam) ? "" : toCellValue(row.vsTeam, "decimal"),
      ...optional.map((col) => toCellValue(col.pick(raw?.stats || {}, raw), col.type)),
      countOnly ? COUNT_ONLY_NOTE : "",
    ];
  });

  return { name: "Theo nhân viên", table: buildTable(columns, tableRows) };
}

// ---- Theo doanh nghiệp ----

// Dòng từ buildCompanyOverview + danh sách kỳ này chưa có tờ (spec company-view-redo L3).
const COMPANY_STATUS_TEXT = { new: "Mới", back: "Quay lại" };

function buildCompaniesSheet(companyRows, lostRows = []) {
  const rows = Array.isArray(companyRows) ? companyRows : [];
  const lost = Array.isArray(lostRows) ? lostRows : [];
  const columns = [
    { header: "Doanh nghiệp", type: "text" },
    { header: "MST", type: "text" },
    { header: "Nhân viên", type: "text" },
    { header: "Tờ khai", type: "int" },
    { header: "Cùng kỳ trước", type: "int" },
    { header: "Chênh lệch", type: "int" },
    { header: "Tỷ trọng (%)", type: "decimal" },
    { header: "Điểm KPI", type: "decimal" },
    { header: "Điểm/tờ", type: "decimal" },
    { header: "Trạng thái", type: "text" },
    { header: "Đại lý", type: "text" },
  ];
  const staffText = (row) => {
    const names = (Array.isArray(row?.staff) ? row.staff : []).map((item) => toText(item?.name)).filter(Boolean);
    if (Number(row?.unassigned) > 0) names.push("Chưa gán");
    return names.join(", ");
  };
  const hasPrev = (row) => row?.prevSame !== null && row?.prevSame !== undefined;
  const tableRows = [
    ...rows.map((row) => [
      toText(row?.name),
      toText(row?.mst),
      staffText(row),
      toCellValue(row?.decls, "int"),
      hasPrev(row) ? toCellValue(row.prevSame, "int") : "",
      hasPrev(row) ? toCellValue((Number(row?.decls) || 0) - (Number(row.prevSame) || 0), "int") : "",
      toCellValue(round1((Number(row?.share) || 0) * 100), "decimal"),
      toCellValue(row?.kpi, "decimal"),
      toCellValue(row?.ppd, "decimal"),
      COMPANY_STATUS_TEXT[row?.status] || "",
      toText(row?.agency),
    ]),
    ...lost.map((row) => [
      toText(row?.name),
      toText(row?.mst),
      "",
      0,
      toCellValue(row?.prevSame, "int"),
      toCellValue(-(Number(row?.prevSame) || 0), "int"),
      0,
      0,
      0,
      "Kỳ này chưa có tờ",
      toText(row?.agency),
    ]),
  ];
  return { name: "Theo doanh nghiệp", table: buildTable(columns, tableRows) };
}


// ---- Theo ngày: mọi ngày của report.daily ----

function buildDailySheet(daily) {
  const rows = Array.isArray(daily) ? daily : [];
  const columns = [
    { header: "Ngày", type: "date" },
    { header: "Thứ", type: "text" },
    { header: "Tờ khai", type: "int" },
    { header: "Điểm KPI", type: "decimal" },
  ];
  const tableRows = rows.map((row) => [
    formatDisplayDate(row?.date) || toText(row?.date),
    weekdayOf(row?.date),
    toCellValue(row?.decls, "int"),
    toCellValue(row?.kpi, "decimal"),
  ]);
  return { name: "Theo ngày", table: buildTable(columns, tableRows) };
}

// ---- Xu hướng 6 tháng ----

function buildTrendSheet(series) {
  const rows = Array.isArray(series) ? series : [];
  const teamSeries = buildTrendTeamSeries(rows);
  const columns = [
    { header: "Tháng", type: "text" },
    { header: "Tờ khai", type: "int" },
    { header: "Điểm KPI", type: "decimal" },
    { header: "Tờ khai năm trước", type: "int" },
    { header: "Điểm KPI năm trước", type: "decimal" },
    ...teamSeries.teams.flatMap((team) => [
      { header: `${team.name} · Tờ khai`, type: "int" },
      { header: `${team.name} · Điểm KPI`, type: "decimal" },
    ]),
  ];
  const tableRows = rows.map((row, index) => {
    const teamRow = teamSeries.rows[index] || {};
    return [
      toText(row?.period) || toText(row?.key),
      toCellValue(row?.decls, "int"),
      toCellValue(row?.kpi, "decimal"),
      row?.declsPrev === null || row?.declsPrev === undefined ? "" : toCellValue(row.declsPrev, "int"),
      row?.kpiPrev === null || row?.kpiPrev === undefined ? "" : toCellValue(row.kpiPrev, "decimal"),
      ...teamSeries.teams.flatMap((team) => {
        const value = teamRow[team.key];
        if (!value) return ["", ""];
        return [toCellValue(value.decls, "int"), toCellValue(value.kpi, "decimal")];
      }),
    ];
  });
  // Server trả 12 tháng: file Excel luôn có đủ, tên sheet theo số tháng thật.
  return { name: `Xu hướng ${rows.length || 12} tháng`, table: buildTable(columns, tableRows) };
}

// ---- Tờ khai: các cột "Chi tiết" như hôm nay, mọi nhân viên, bỏ dòng isAdjustment ----

function buildDeclsSheet(staffList, columnVisibility) {
  const items = Array.isArray(staffList) ? staffList : [];
  const entries = items.flatMap((owner) =>
    (Array.isArray(owner?.rows) ? owner.rows : [])
      .filter((row) => row?.isAdjustment !== true)
      .map((row) => ({
        row,
        staffName: toText(row?.nhan_vien) || toText(owner?.name),
        teamName: toText(owner?.teamLabel),
      })),
  );
  const optional = visibleOptional(OPTIONAL_DETAIL_COLUMNS, columnVisibility);
  const columns = [
    { header: "Ngày", type: "date" },
    { header: "Số tờ khai", type: "text" },
    { header: "Nhân viên", type: "text" },
    { header: "Tổ đội", type: "text" },
    { header: "Loại hình", type: "text" },
    { header: "Nhập/Xuất", type: "text" },
    ...optional,
    { header: "Điểm KPI", type: "decimal" },
    { header: "MST", type: "text" },
    { header: "Công ty", type: "text" },
  ];
  const tableRows = entries.map((entry) => {
    const row = entry.row || {};
    return [
      formatDisplayDate(row.date) || toText(row.displayDate),
      toText(row.so_tk),
      entry.staffName,
      entry.teamName,
      toText(row.loai_hinh),
      row.isExport ? "Xuất" : "Nhập",
      ...optional.map((col) => toCellValue(col.pick(row), col.type)),
      toCellValue(row.kpi, "decimal"),
      toText(row.mst),
      toText(row.cong_ty),
    ];
  });
  return { name: "Tờ khai", table: buildTable(columns, tableRows) };
}

// ---- Phiếu điểm: các dòng điều chỉnh đã áp dụng trong kỳ ----

function buildAdjustmentsSheet(applied) {
  const rows = Array.isArray(applied) ? applied : [];
  const hasServices = rows.some((entry) => entry?.serviceDate);
  const hasBeneficiary = rows.some((entry) => entry?.beneficiaryTaxCode);
  const columns = [
    { header: "Tháng", type: "text" },
    { header: "Nhân viên", type: "text" },
    { header: "Tổ đội", type: "text" },
    { header: "Loại", type: "text" },
    { header: "Số lượng", type: "decimal" },
    { header: "Điểm", type: "decimal" },
    { header: "Ghi chú", type: "text" },
    ...(hasServices ? [
      { header: "Ngày làm dịch vụ", type: "date" },
      { header: "Bên thuê dịch vụ", type: "text" },
      { header: "MST bên thuê", type: "text" },
    ] : []),
    ...(hasBeneficiary ? [
      { header: "Doanh nghiệp được phục vụ", type: "text" },
      { header: "MST doanh nghiệp được phục vụ", type: "text" },
    ] : []),
  ];
  const tableRows = rows.map((entry) => [
    // Shape production qua toAdjustments (reportingClient.js): displayDate/date + kpi;
    // giữ month/period/totalPoints cho caller cũ nếu có.
    monthLabel(entry?.month ?? entry?.period ?? entry?.displayDate ?? entry?.date),
    firstText(entry?.staffName, entry?.staff_name, entry?.staff, entry?.nhan_vien),
    firstText(entry?.teamName, entry?.team_name, entry?.team),
    firstText(entry?.categoryLabel, entry?.category_label, entry?.label, entry?.category),
    toCellValue(entry?.quantity, "decimal"),
    toCellValue(entry?.totalPoints ?? entry?.total_points ?? entry?.points ?? entry?.kpi, "decimal"),
    firstText(entry?.note, entry?.reason),
    ...(hasServices ? [
      formatDisplayDate(entry?.serviceDate),
      toText(entry?.customerName),
      toText(entry?.customerTaxCode),
    ] : []),
    ...(hasBeneficiary ? [toText(entry?.beneficiaryName), toText(entry?.beneficiaryTaxCode)] : []),
  ]);
  return { name: "Phiếu điểm", table: buildTable(columns, tableRows) };
}

/**
 * Dataset đầy đủ cho nút "Xuất báo cáo" (design 18.1). `report` là read model rows:1;
 * `teamRows`/`staffRows`/`companyRows` là các dòng view đã build (không lọc, sắp xếp mặc định).
 * Trả về { range, sheets, csv }: sheet không có dòng thì bỏ, trừ sheet đầu "Tổng quan".
 */
export function buildReportExportDataset({
  report = null,
  view = "overview",
  teamRows = [],
  staffRows = [],
  companyRows = [],
  companyLostRows = [],
  insights = [],
  columnVisibility = {},
  exportedAt = "",
} = {}) {
  const sheets = [
    buildOverviewSheet(report, exportedAt),
    buildInsightsSheet(insights),
    buildTeamsSheet(teamRows, report, columnVisibility),
    buildStaffSheet(staffRows, report, columnVisibility),
    buildCompaniesSheet(companyRows, companyLostRows),
    buildDailySheet(report?.daily),
    buildTrendSheet(report?.trend?.series),
    buildDeclsSheet(report?.staff?.list, columnVisibility),
    buildAdjustmentsSheet(report?.adjustments?.applied),
  ].filter((sheet, index) => index === 0 || sheet.table.rows.length > 0);

  const viewConfig = CSV_VIEW_MAP[view] || CSV_VIEW_MAP.overview;
  const csvSheet = sheets.find((sheet) => sheet.name === viewConfig.sheet) || sheets[0];

  return {
    range: { from: toText(report?.range?.from), to: toText(report?.range?.to) },
    sheets,
    csv: { slug: viewConfig.slug, table: csvSheet.table },
  };
}

function toFileDatePart(value) {
  const display = formatDisplayDate(value);
  return /^\d{2}\/\d{2}\/\d{4}$/.test(display) ? display.replace(/\//g, "-") : "";
}

/**
 * Tên file xuất (design 18.1): Excel `bao-cao-kpi-<from>-<to>.xlsx` (không slug);
 * CSV/PDF theo view `bao-cao-kpi-<slug>-<from>-<to>`. Ngày dd-mm-yyyy.
 */
export function buildReportExportFileName(range, ext, slug = "") {
  const from = toFileDatePart(range?.from);
  const to = toFileDatePart(range?.to);
  const viewPart = toText(slug) ? `${toText(slug)}-` : "";
  if (!from && !to) return `bao-cao-kpi-${viewPart}tat-ca.${ext}`;
  return `bao-cao-kpi-${viewPart}${from || "dau-ky"}-${to || "hien-tai"}.${ext}`;
}

/** Có tờ khai hoặc phiếu dịch vụ đã tính điểm thì có dữ liệu để xuất. */
export function resolveReportExportBlockReason({ reportLoading = false, reportError = "", summary = {} } = {}) {
  const hasData = Number(summary?.decls || 0) > 0 || Number(summary?.serviceCount || 0) > 0;
  const error = toText(reportError);
  if (error) return `${ERROR_PREFIX}: ${error}`;
  if (reportLoading && !hasData) return LOADING_MESSAGE;
  if (!hasData) return REPORT_EXPORT_EMPTY_MESSAGE;
  return "";
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

/** Thời điểm xuất/in theo đúng định dạng design 18.1: "dd/mm/yyyy hh:mm" (giờ 24h, 2 chữ số). */
export function formatExportTimestamp(input) {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Dòng dữ liệu cho dataset export từ read model rows:1 — cùng pipeline các view dùng
 * (không lọc, sắp xếp mặc định): teamRows từ buildTeamRows, staffRows đã gắn hạng/move/vsTeam,
 * companyRows/companyLostRows từ buildCompanyOverview. Dùng trong menu xuất sau khi fetch model rows:1.
 */
export function buildReportExportRows(model) {
  const teams = Array.isArray(model?.teams?.list) ? model.teams.list : [];
  const staff = Array.isArray(model?.staff?.list) ? model.staff.list : [];
  const prevTeams = Array.isArray(model?.previous?.teams) ? model.previous.teams : [];
  const prevStaff = Array.isArray(model?.previous?.staff) ? model.previous.staff : [];

  const prevKpiByKey = new Map();
  for (const entry of prevTeams) {
    if (entry?.key) prevKpiByKey.set(entry.key, Number(entry.kpi) || 0);
  }

  return {
    teamRows: buildTeamRows(teams, prevKpiByKey),
    staffRows: attachTeamAverage(attachRanks(buildStaffRows(staff), buildRankMoves(staff, prevStaff))),
    ...(() => {
      const overview = buildCompanyOverview({ staff, companyInsights: model?.companyInsights ?? null });
      return { companyRows: overview.rows, companyLostRows: overview.lost };
    })(),
  };
}

/** Nút "Xuất Excel" của tab Theo doanh nghiệp (spec company-view-redo L3): chỉ một trang tính. */
export function buildCompanyExportDataset({ range = null, overview = null } = {}) {
  const sheet = buildCompaniesSheet(overview?.rows ?? [], overview?.lost ?? []);
  return {
    range: { from: toText(range?.from), to: toText(range?.to) },
    sheets: [sheet],
    csv: { slug: CSV_VIEW_MAP.companies.slug, table: sheet.table },
  };
}
