import { triggerDownload } from "../../lib/reportExport/core.js";
import { formatYmdDate } from "./rulesEditorCopy.js";
import { exceptionLabels } from "./model/licenseException.js";

const WIDTHS = [28, 15, 15, 14, 15, 13];
const FULL_ROW = [[1, 6]];
const GROUP_COLUMNS = [[1, 1], [2, 3], [4, 4], [5, 5], [6, 6]];
const SCORE_COLUMNS = [[1, 1], [2, 3], [4, 5], [6, 6]];
const COLOR = {
  navy: "FF102B43",
  blue: "FF0B6591",
  pale: "FFE8F1F7",
  alternate: "FFF1F6FA",
  ink: "FF172D40",
  muted: "FF4D6479",
  gold: "FFFFD36C",
  white: "FFFFFFFF",
};

const titleStyle = { fill: COLOR.navy, color: COLOR.white, bold: true };

function estimateHeight(layout, values, fontSize, minimum) {
  const lines = layout.map(([start, end], index) => {
    const width = WIDTHS.slice(start - 1, end).reduce((sum, column) => sum + column, 0);
    const charsPerLine = Math.max(8, Math.floor((width - 3) * 10 / fontSize));
    return String(values[index] ?? "").split("\n").reduce((count, part) => (
      count + Math.max(1, Math.ceil(part.length / charsPerLine))
    ), 0);
  });
  return Math.min(409, Math.max(minimum, Math.max(...lines) * (fontSize + 3) + 3));
}

function writeRow(sheet, layout, values, minimumHeight, {
  fill = COLOR.white, color = COLOR.ink, bold = false, size = 11, italic = false,
} = {}) {
  const row = sheet.addRow([]);
  row.height = estimateHeight(layout, values, size, minimumHeight);
  for (const [index, [first, last]] of layout.entries()) {
    const value = values[index] ?? "";
    if (last > first) sheet.mergeCells(row.number, first, row.number, last);
    const cell = row.getCell(first);
    cell.value = value;
    cell.font = { name: "Calibri", size, bold, italic, color: { argb: color } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    cell.alignment = {
      vertical: "middle", wrapText: true, indent: 1,
      horizontal: typeof value === "number" ? "right" : "left",
    };
    if (typeof value === "number") cell.numFmt = "0.############";
  }
}

function sectionHeading(sheet, title, layout, headings) {
  sheet.addRow([]).height = 7;
  writeRow(sheet, FULL_ROW, [title], 21, { ...titleStyle, fill: COLOR.blue });
  writeRow(sheet, layout, headings, 23, { fill: COLOR.pale, bold: true });
}

function scoreRows(sheet, rows) {
  rows.forEach((values, index) => writeRow(sheet, SCORE_COLUMNS, values, 19, {
    fill: index % 2 ? COLOR.alternate : COLOR.white,
  }));
}

function groupRows(sheet, groups) {
  sectionHeading(sheet, "Nhóm loại hình và bậc điểm", GROUP_COLUMNS,
    ["Nhóm", "Mã hoặc khoảng mục hàng", "Điểm cơ bản", "Điểm / mục", "Điểm bậc"]);
  if (!groups.length) writeRow(sheet, FULL_ROW, ["Chưa có nhóm loại hình"], 19);
  for (const group of groups) {
    const name = group.title;
    const tiers = group.tiers || [];
    const isCumulative = group.tierMode === "cumulative";
    // Giống cách tính KPI: ưu tiên điểm mỗi mục khi khác 0, chỉ dùng bậc khi điểm mỗi mục bằng 0.
    const activeTiers = group.perItem === 0 && tiers.length > 0;
    writeRow(sheet, GROUP_COLUMNS, [name, group.codes.join(", "), group.base,
      activeTiers ? "Theo bậc" : group.perItem], 20, { fill: COLOR.alternate, bold: true });

    if (group.description) {
      writeRow(sheet, [[1, 1], [2, 6]], ["Phạm vi", group.description], 18,
        { color: COLOR.muted, size: 10, italic: true });
    }
    if (activeTiers) {
      writeRow(sheet, [[1, 1], [2, 6]], ["Cách tính bậc", isCumulative ? "Cộng dồn các bậc đã đạt" : "Lấy bậc phù hợp"],
        18, { color: COLOR.muted, size: 10, italic: true });
    }
    tiers.forEach((tier, index) => {
      const from = tier.from;
      const range = isCumulative || !Number.isFinite(tier.to) ? `Từ ${from} trở lên` : `${from}–${tier.to}`;
      const label = activeTiers ? `${name} · Bậc ${index + 1}` : `${name} · Bậc lưu`;
      writeRow(sheet, GROUP_COLUMNS, [label, activeTiers ? range : `${range} · không áp dụng`, "", "", tier.add], 19);
    });
  }
}

function permitRows(sheet, license) {
  const excluded = license.exclude || {};
  const codes = excluded.codes || [];
  const agencies = excluded.agencies || [];
  sectionHeading(sheet, "Giấy phép", SCORE_COLUMNS, ["Quy tắc", "Đại lý HQ", "Mã giấy phép", "Điểm / mã"]);
  scoreRows(sheet, [
    ["Điểm mặc định", "", "Mã đủ điều kiện", license.defaultPoints],
    ...(license.codePoints || []).map(row => ["Điểm riêng theo mã", "", row.code, row.points]),
    ["Loại trừ chung", "", codes.length ? codes.join(", ") : "Không có"],
    ...agencies.map(row => ["Loại trừ theo đại lý", [row.agency, row.taxCode].filter(Boolean).join("\n"), row.codes.join(", ")]),
  ]);
  if (license.exceptions?.length) {
    sectionHeading(sheet, "Ngoại lệ giấy phép", SCORE_COLUMNS, ["MST và phạm vi", "Hiệu lực và lý do", "Mã giấy phép", "Xử lý"]);
    scoreRows(sheet, license.exceptions.map(row => {
      const { scope, action, period, codes } = exceptionLabels(row);
      return [row.taxCode + "\n" + scope, period + "\n" + row.reason, codes, action];
    }));
  }
}

function bonusRows(sheet, { co, channel }) {
  sectionHeading(sheet, "Điểm cộng C/O và phân luồng", SCORE_COLUMNS, ["Khoản cộng", "Đơn vị", "Trạng thái", "Điểm"]);
  const coStatus = co.enabled ? "Bật" : "Tắt";
  const channelStatus = channel.enabled ? "Bật" : "Tắt";
  scoreRows(sheet, [
    ["Có C/O", "Mỗi tờ khai", coStatus, co.points],
    ["Dòng C/O", "Mỗi dòng", coStatus, co.perLine],
    ["Luồng xanh", "Mỗi tờ khai", channelStatus, channel.xanh],
    ["Luồng vàng", "Mỗi tờ khai", channelStatus, channel.vang],
    ["Luồng đỏ", "Mỗi tờ khai", channelStatus, channel.do],
  ]);
}

export async function buildRuleSetWorkbook({ snapshot, effectiveFrom, status, isDefault }) {
  // ExcelJS dùng entry browser của gói khi Vite đóng gói. Chỉ tải khi người dùng yêu cầu xuất.
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Golden Logistics";
  workbook.title = `Bộ quy tắc KPI · ${snapshot.name}`;
  const sheet = workbook.addWorksheet("Bộ quy tắc KPI", {
    properties: { tabColor: { argb: COLOR.blue } },
    views: [{ state: "frozen", ySplit: 3, showGridLines: false }],
    pageSetup: {
      paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      printTitlesRow: "1:3",
      margins: { left: 0.32, right: 0.32, top: 0.38, bottom: 0.42, header: 0.18, footer: 0.18 },
    },
  });
  sheet.columns = WIDTHS.map(width => ({ width }));
  sheet.headerFooter.oddFooter = "&LGolden Logistics&RTrang &P / &N";

  const groups = Object.values(snapshot.groups || {});
  const date = formatYmdDate(effectiveFrom);
  const metadata = [
    `Phiên bản đã lưu ${snapshot.version ?? "—"}`,
    date && `Hiệu lực từ ${date}`,
    status,
  ].filter(Boolean).join("  ·  ");
  writeRow(sheet, FULL_ROW, ["GOLDEN LOGISTICS  ·  BỘ QUY TẮC KPI"], 20, { ...titleStyle, color: COLOR.gold });
  writeRow(sheet, FULL_ROW, [snapshot.name], 32, { ...titleStyle, size: 23 });
  writeRow(sheet, FULL_ROW, [metadata], 22, { fill: COLOR.pale, bold: true });
  writeRow(sheet, FULL_ROW, [`Mặc định ${isDefault ? "có" : "không"}  ·  ${groups.length} nhóm loại hình`],
    19, { color: COLOR.muted, size: 10 });
  if (snapshot.description) writeRow(sheet, FULL_ROW, [snapshot.description], 23, { color: COLOR.muted });

  groupRows(sheet, groups);
  permitRows(sheet, snapshot.license);
  bonusRows(sheet, snapshot.bonuses);
  sheet.pageSetup.printArea = `A1:F${sheet.rowCount}`;
  return workbook;
}

export async function downloadRuleSetWorkbook(entry) {
  const workbook = await buildRuleSetWorkbook(entry);
  const data = await workbook.xlsx.writeBuffer();
  const blob = new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const { name, version } = entry.snapshot;
  const slug = name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
  const versionSuffix = version == null ? "" : `-v${version}`;
  triggerDownload(blob, `bo-quy-tac-kpi${slug ? "-" + slug : ""}${versionSuffix}.xlsx`);
}
