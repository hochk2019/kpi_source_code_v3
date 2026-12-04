import { findSlipOption } from "../../../../packages/domain/src/slipPoints.js";
import { stripDiacritics } from "../../../lib/storeCoreHelpers.js";
import { HISTORY, fillCopy } from "../pointSlipsCopy.js";

// View model thuan cua trang Diem cong tru (design 5.2/5.4). Khong React, khong noi mang.

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** ±điểm theo design 5.2: dấu + cho dương, − (U+2212) cho âm, không dấu cho 0; phần thập phân vi-VN. */
export function formatPoints(n) {
  const value = num(n);
  const abs = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(Math.abs(value));
  if (value > 0) return `+${abs}`;
  if (value < 0) return `−${abs}`;
  return abs;
}

/** '2026-11' → 'Tháng 11/2026'; '2026-01' → 'Tháng 1/2026' (không số 0 đầu). */
export function monthLabel(month) {
  const [year, mm] = `${month ?? ""}`.split("-");
  return `Tháng ${Number(mm)}/${year}`;
}

/** Dời tháng 'YYYY-MM' theo delta (âm/dương), qua năm đúng. */
export function shiftMonth(month, delta) {
  const [year, mm] = `${month}`.split("-").map(Number);
  const index = year * 12 + (mm - 1) + num(delta);
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}

/** Tháng gần nhất phía trước có count > 0 trong monthCounts ({ 'YYYY-MM': n }), hoặc null. */
export function nearestEarlierMonth(monthCounts, month) {
  const counts = monthCounts && typeof monthCounts === "object" ? monthCounts : {};
  const earlier = Object.keys(counts)
    .filter((key) => key < month && num(counts[key]) > 0)
    .sort();
  return earlier.length ? earlier[earlier.length - 1] : null;
}

/** Năm con số của strip: chỉ phiếu đã duyệt tính vào ba tổng điểm; chờ duyệt vẫn đếm. */
export function monthNumbers(items) {
  const rows = Array.isArray(items) ? items : [];
  let pending = 0;
  let plus = 0;
  let minus = 0;
  for (const row of rows) {
    if (row?.status === "pending") pending += 1;
    if (row?.status !== "approved") continue;
    const total = num(row.totalPoints);
    if (total > 0) plus += total;
    if (total < 0) minus += total;
  }
  return { total: rows.length, pending, plus, minus, net: plus + minus };
}

const haystackOf = (row) => stripDiacritics([
  row?.staffName ?? "",
  row?.fullLabel ?? "",
  (Array.isArray(row?.references) ? row.references : []).join(" "),
  row?.companyName ?? "",
  row?.note ?? "",
].join(" ")).toLowerCase();

/** Lọc items theo trạng thái URL (design 5.4); tháng đã do máy chủ áp. */
export function filterSlips(items, state, viewer) {
  const rows = Array.isArray(items) ? items : [];
  const q = stripDiacritics(state?.q ?? "").toLowerCase();
  return rows.filter((row) => {
    if (!row) return false;
    if (state?.status && row.status !== state.status) return false;
    if (state?.team && row.teamName !== state.team) return false;
    if (state?.group) {
      const option = findSlipOption(row.optionKey);
      if (!option || option.group !== state.group) return false;
    }
    if (state?.staff && row.staffName !== state.staff) return false;
    if (state?.mine && viewer?.staffName && row.staffName !== viewer.staffName) return false;
    if (q && !haystackOf(row).includes(q)) return false;
    return true;
  });
}

/** Tổng đã duyệt của một người trong tháng trước/sau khi phiếu này có hiệu lực (design 5.6 mục 8).
 *  before gồm cả phiếu đang sửa nếu nó đã duyệt; after thay phần của phiếu đó bằng total mới. */
export function staffTotalChange(items, staffName, month, slipId, total) {
  const rows = Array.isArray(items) ? items : [];
  let before = 0;
  let editingShare = 0;
  for (const row of rows) {
    if (!row || row.status !== "approved") continue;
    if (row.staffName !== staffName || row.month !== month) continue;
    const value = num(row.totalPoints);
    before += value;
    if (slipId && row.id === slipId) editingShare = value;
  }
  return { before, after: before - editingShare + num(total) };
}

// Chi tiết duyệt ngay của người duyệt (design 6.5): hiện "{actor}: {detail viết thường chữ đầu}".
const IMMEDIATE_APPROVE_DETAILS = [
  "Người duyệt nhập, có hiệu lực ngay",
  "Người duyệt sửa, có hiệu lực ngay",
  "Chấm điểm cả tổ",
];

/** Câu lịch sử của một entry { actor, action, detail } theo đúng bảng copy 6.5. */
export function historyLine(entry) {
  const actor = entry?.actor ?? "";
  const action = entry?.action ?? "";
  const detail = entry?.detail ?? "";
  if (action === "create") {
    if (detail.startsWith("Nhập từ Excel")) return fillCopy(HISTORY.imported, { actor });
    return fillCopy(HISTORY.create, { actor });
  }
  if (action === "update") return fillCopy(HISTORY.update, { actor });
  if (action === "status.approved") {
    if (detail.startsWith("Duyệt tự động")) return detail;
    if (IMMEDIATE_APPROVE_DETAILS.includes(detail)) {
      return `${actor}: ${detail.charAt(0).toLowerCase()}${detail.slice(1)}`;
    }
    return fillCopy(HISTORY.approved, { actor });
  }
  if (action === "status.rejected") return fillCopy(HISTORY.rejected, { actor, detail });
  if (action === "status.pending") return fillCopy(HISTORY.resent, { actor });
  return fillCopy(HISTORY.other, { actor, action });
}

/** Câu giải thích cách tính điểm trên panel (design 5.5): "1 × −1,5 = −1,5 điểm",
 *  có bổ sung "1 × +2,0 + 3 × +0,5 = +3,5 điểm"; phiếu chấm điểm "Tốt (+5,0)". */
export function computationText(slip, types = []) {
  if (!slip) return "";
  if (slip.kind === "grade") {
    const type = (types ?? []).find((entry) => entry.optionKey === slip.optionKey);
    const grade = type?.grades?.find((entry) => entry.value === slip.grade);
    return `${grade?.label ?? ""} (${formatPoints(slip.grade)})`;
  }
  const main = `${slip.quantity ?? 0} × ${formatPoints(slip.unitPoints)}`;
  const extra = slip.extraQuantity
    ? ` + ${slip.extraQuantity} × ${formatPoints(slip.extraUnitPoints)}`
    : "";
  return `${main}${extra} = ${formatPoints(slip.totalPoints)} điểm`;
}
