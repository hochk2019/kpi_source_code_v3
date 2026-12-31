// View-model thuần của hàng tờ khai trên trang danh sách (design 7.3). Không React, không nối mạng.
// Đầu vào là row của GET /api/v4/declarations/page (buildCanonicalDeclaration + key/late/duplicate/
// licenseReconcileState/deleted_at). Nhãn hiệu trống dùng "—" đúng design 7.3.

import { normalizeCustomsChannel } from "../../../../packages/domain/src/customsChannel.js";
import { evaluateStoredLicenses } from "../../../../packages/domain/src/licensePolicy.js";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

export const CHANNEL_LABELS = Object.freeze({
  xanh: "Xanh",
  vang: "Vàng",
  do: "Đỏ",
});

const text = (value) => (typeof value === "string" ? value.trim() : "");
const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** '2026-11-05' hoặc timestamp '2026-12-05 03:00:11+07' → '05/11/2026'; lạ/rỗng → '—'. */
export function formatDeclDate(value) {
  const match = DATE_PATTERN.exec(text(value));
  if (!match) return "—";
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** Ngày trong câu chú thích về muộn (design 7.8 lateNote): cùng dd/mm/yyyy. */
export function formatLateNoteDate(value) {
  return formatDeclDate(value);
}

/** Badge keys của một hàng, thứ tự theo bảng copy 7.8: rà soát → về muộn → đối chiếu → trùng số → đã xoá. */
export function declBadges(row) {
  const badges = [];
  if (!row || typeof row !== "object") return badges;
  if (row.reviewed) badges.push("reviewed");
  if (row.late) badges.push("late");
  if (row.licenseReconcileState === "stale") badges.push("stale");
  if (row.duplicate) badges.push("duplicate");
  if (text(row.deleted_at)) badges.push("deleted");
  return badges;
}

/** Map hàng server thành view cho bảng/panel. Hàng null vẫn trả view an toàn. */
// Mã giấy phép còn hiệu lực: licenseCodes server đã tính sẵn; hàng cũ thiếu trường này thì lấy mã
// nguồn trừ mã bị quy tắc loại trừ. Không dùng mã nguồn thô — mã bị loại trừ không được tính
// (design 5 Q1), panel chi tiết và điểm KPI cũng đếm như vậy.
function effectiveLicenseCodes(source) {
  if (Array.isArray(source.licenseCodes) && source.licenseCodes.length) return source.licenseCodes;
  const sourceCodes = Array.isArray(source.licenseSourceCodes) ? source.licenseSourceCodes : [];
  const excluded = new Set(Array.isArray(source.licenseExcludedCodes) ? source.licenseExcludedCodes : []);
  return sourceCodes.filter((code) => !excluded.has(code));
}

// Cùng một kết quả cho bảng, hai tab chi tiết và Excel. Tờ sửa tay chỉ chốt số
// lượng, không biết người sửa đã chọn các mã nào để phân bổ điểm cho từng mã.
export function declarationLicenses(row, rules) {
  const manualCount = row.licenseManualCount ?? row.manual_license_count;
  const manual = row.licenseReconcileState === "manual" || row.licenseRuleStamp === "manual"
    || (manualCount != null && manualCount !== "" && Number(manualCount) >= 0);
  if (manual) {
    return { manual, count: num(manualCount ?? row.license_count), includedCodes: [], excludedCodes: [], pendingCodes: [], decisions: [] };
  }
  if (rules && (row.licenseSourceCodes?.length || row.licenseCodes?.length)) {
    const evaluation = evaluateStoredLicenses(row, rules);
    if (evaluation.sourceCodes.length) return { ...evaluation, count: evaluation.includedCodes.length };
  }
  const includedCodes = effectiveLicenseCodes(row);
  return {
    count: num(row.license_count) || includedCodes.length, includedCodes,
    excludedCodes: Array.isArray(row.licenseExcludedCodes) ? row.licenseExcludedCodes : [],
    pendingCodes: [], decisions: [],
  };
}

// Chữ số thứ 12 của số tờ khai = số lần khai sửa đổi, bổ sung (Công văn 5922/TCHQ-VNACCS; Lan chọn
// hiển thị 2026-12-07). Chỉ tách khi số đầy đủ đúng 12 chữ số và khớp 11 số chính.
export function amendmentSuffixOf(number, full) {
  const main = text(number);
  const digits = text(full).replace(/\D/g, "");
  return main.length === 11 && digits.length === 12 && digits.startsWith(main) ? digits.slice(11) : "";
}

export function declarationAgencyLabel(row, fallback = "—") {
  if (row.payerState === "pending") return "Chờ xác nhận";
  if (row.payerState === "direct") return "Trực tiếp";
  return text(row.agencyDisplayName) || text(row.agency_text ?? row.agency) || fallback;
}

export function declRowView(row, rules = null) {
  const source = row && typeof row === "object" ? row : {};
  const number = text(source.so_tk);
  const branch = text(source.branch);
  const key = text(source.key) || (number ? `${number}_${branch}` : "");
  const date = text(source.declared_at);
  const coCount = num(source.co_line_count);
  const staff = text(source.staff_name_snapshot);
  const agency = text(source.agency_text ?? source.agency);
  const licenses = declarationLicenses(source, rules);
  return {
    key,
    number,
    numberFull: text(source.so_tk_full) || number,
    numberSuffix: amendmentSuffixOf(number, source.so_tk_full),
    branch,
    date,
    dateLabel: formatDeclDate(date),
    mst: text(source.mst),
    company: text(source.company_name),
    typeCode: text(source.customs_type_code),
    channel: normalizeCustomsChannel(source.customs_channel ?? source.phan_luong),
    channelLabel: CHANNEL_LABELS[normalizeCustomsChannel(source.customs_channel ?? source.phan_luong)] ?? "",
    isExport: Boolean(source.is_export),
    itemCount: num(source.item_count),
    licenseCount: licenses.count,
    licenseCodes: licenses.includedCodes,
    pendingLicenseCodes: licenses.pendingCodes,
    coCount,
    coLabel: coCount > 0 ? String(coCount) : "—",
    staff,
    staffLabel: staff || "—",
    team: text(source.team_name_snapshot),
    agency,
    agencyLabel: declarationAgencyLabel(source),
    payerSuggestion: source.payerState === "pending" ? text(source.payerSuggestion) : "",
    reviewed: Boolean(source.reviewed),
    late: Boolean(source.late),
    duplicate: Boolean(source.duplicate),
    deleted: Boolean(text(source.deleted_at)),
    deletedAt: text(source.deleted_at),
    lateArrivalAt: text(source.late_arrival_at),
    reconcileState: text(source.licenseReconcileState),
    badges: declBadges(source),
    // ecus-operator-attribution design 5.5: máy chủ gắn sẵn; null khi chưa có thông tin máy.
    operator: source.operator && typeof source.operator === "object" ? source.operator : null,
  };
}
