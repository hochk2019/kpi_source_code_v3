import { computeSlipPoints, findSlipOption, roundSlipPoint } from "../../../../packages/domain/src/slipPoints.js";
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

const searchKey = (text) => stripDiacritics(text).toLowerCase().replace(/đ/g, "d").replace(/(\d)-(?=\d)/g, "$1");
const haystackOf = (row) => searchKey([
  row?.staffName ?? "",
  row?.fullLabel ?? "",
  (Array.isArray(row?.references) ? row.references : []).join(" "),
  row?.companyName ?? "",
  row?.taxCode ?? "",
  row?.customerName ?? "",
  row?.customerTaxCode ?? "",
  row?.beneficiaryName ?? "",
  row?.beneficiaryTaxCode ?? "",
  row?.note ?? "",
].join(" "));

/** Lọc items theo trạng thái URL (design 5.4); tháng đã do máy chủ áp. */
export function filterSlips(items, state, viewer, types = []) {
  const rows = Array.isArray(items) ? items : [];
  const typeList = Array.isArray(types) ? types : [];
  const q = searchKey(state?.q ?? "");
  return rows.filter((row) => {
    if (!row) return false;
    if (state?.status && row.status !== state.status) return false;
    if (state?.team && row.teamName !== state.team) return false;
    if (state?.group) {
      const type = typeList.find((entry) => entry?.optionKey === row.optionKey);
      const optionGroup = type?.group ?? findSlipOption(row.optionKey)?.group ?? "";
      if (row.optionKey !== state.group && optionGroup !== state.group) return false;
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

// Adapter của design 5.6 mục 8: types do GET /page trả đã là mức điểm hiệu lực,
// còn computeSlipPoints nhận settings. Dựng settings tối thiểu để preview dùng đúng cùng công thức;
// đây chỉ là xem trước, máy chủ vẫn là nơi quyết định điểm lưu.
export function settingsFromTypes(types) {
  const categories = {};
  for (const type of Array.isArray(types) ? types : []) {
    const category = type?.category;
    if (!category) continue;
    const target = categories[category] ?? (categories[category] = {});
    const unit = Number(type.unit);
    if (Number.isFinite(unit)) {
      target.defaultUnit = unit;
      if (type.optionKey === "support_misc") target.modeUnits = { ...(target.modeUnits ?? {}), dynamic: unit };
      if (type.licenseCode) target.licensePoints = { ...(target.licensePoints ?? {}), [type.licenseCode]: unit };
      if (type.optionKey === "license_zb99") target.licensePoints = { ...(target.licensePoints ?? {}), ZB99: unit };
    }
    const extraUnit = Number(type.extraUnit);
    if (Number.isFinite(extraUnit)) target.extraUnitPoints = extraUnit;
  }
  return { categories };
}

/** Tính điểm xem trước của form bằng danh mục hiệu lực của trang (fallback slipPoints). */
export function previewSlipPoints({ optionKey, quantity, grade, extraQuantity, types } = {}) {
  const pageType = (Array.isArray(types) ? types : []).find((entry) => entry?.optionKey === optionKey);
  if (pageType) {
    if (pageType.kind === "grade") {
      const grades = Array.isArray(pageType.grades) ? pageType.grades : [];
      if (grades.length > 0 && !grades.some((g) => g.value === grade)) {
        return { ok: false, error: "invalid_grade" };
      }
      return {
        ok: true,
        quantity: 1,
        unitPoints: grade,
        extraQuantity: null,
        extraUnitPoints: null,
        totalPoints: grade,
      };
    }
    if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      return { ok: false, error: "invalid_quantity" };
    }
    const unit = Number(pageType.unit ?? 0);
    const hasExtra = Boolean(pageType.hasExtra ?? (pageType.extraUnit !== null && pageType.extraUnit !== undefined));
    let extra = null;
    let extraUnitPoints = null;
    if (hasExtra) {
      const given = extraQuantity === undefined || extraQuantity === null ? 0 : extraQuantity;
      if (!Number.isFinite(given) || !Number.isInteger(given) || given < 0 || given > 1000) {
        return { ok: false, error: "invalid_extra" };
      }
      extra = given;
      extraUnitPoints = Number(pageType.extraUnit ?? 0);
    }
    const totalPoints = roundSlipPoint(quantity * unit + (extra ?? 0) * (extraUnitPoints ?? 0));
    return {
      ok: true,
      quantity,
      unitPoints: unit,
      extraQuantity: extra,
      extraUnitPoints,
      totalPoints,
    };
  }
  return computeSlipPoints({
    optionKey,
    quantity,
    grade,
    extraQuantity,
    settings: settingsFromTypes(types),
  });
}

export function resolveSlipFullLabel(slip, types = []) {
  const match = (Array.isArray(types) ? types : []).find((entry) => entry?.optionKey === slip?.optionKey);
  return match?.fullLabel || slip?.fullLabel || "";
}

/** Nhãn mức trong cấu hình cũ có thể là "Tốt (+5)"; copy form cần nhãn trần "Tốt". */
export function gradeBaseLabel(label) {
  return String(label ?? "").replace(/\s*\([^)]*\)\s*$/, "");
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
