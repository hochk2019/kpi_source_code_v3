export const NO_TAX_CODE_MST = "9999999999998";
export const NO_TAX_CODE_LABEL = "Không có MST";
export const MST_SAVE_CONFIRM = { title: "MST nghi sai định dạng", confirmLabel: "Vẫn lưu" };
const LIST_LIMIT = 10;
const result = (normalized, kind, leadingZeroLost = false) => ({ normalized, kind, leadingZeroLost });

/**
 * Phân loại MST: bỏ khoảng trắng, dấu chấm, dấu gạch rồi xét số chữ số.
 * 10 chữ số = doanh nghiệp. 12 chữ số = hộ kinh doanh hoặc cá nhân. 13 chữ số = chi nhánh, không rút về 10.
 * 9 chữ số = ô số Excel làm mất số 0 đầu của MST 10 số → thêm 0, leadingZeroLost = true.
 * @returns {{ normalized: string, kind: 'empty'|'mst10'|'mst12'|'branch13'|'no_tax_code'|'invalid', leadingZeroLost: boolean }}
 */
export function classifyMst(raw) {
  const text = String(raw ?? "").trim();
  const digits = text.replace(/\D/g, "");
  if (!digits) return result("", "empty");
  if (!/^[\d\s.-]+$/.test(text)) return result(digits, "invalid");
  if (digits === NO_TAX_CODE_MST) return result(digits, "no_tax_code");
  if (digits.length === 10) return result(digits, "mst10");
  if (digits.length === 12) return result(digits, "mst12");
  if (digits.length === 13) return result(digits, "branch13");
  if (digits.length === 9) return result(`0${digits}`, "mst10", true);
  return result(digits, "invalid");
}

/** MST được đưa vào danh sách gán: doanh nghiệp, hộ kinh doanh/cá nhân, hoặc chi nhánh. */
export function isAssignableMstKind(kind) {
  return kind === "mst10" || kind === "mst12" || kind === "branch13";
}

export function getMstDisplayLabel(mst) {
  return classifyMst(mst).kind === "no_tax_code" ? NO_TAX_CODE_LABEL : "";
}

/** entries: [{ where: "Dòng 3", raw }] → các mục MST nghi sai (invalid hoặc 9 chữ số). */
export function collectMstWarnings(entries) {
  const warnings = [];
  for (const entry of entries || []) {
    const raw = String(entry?.raw ?? "").trim();
    const info = classifyMst(raw);
    if (info.kind === "invalid" || info.leadingZeroLost) warnings.push({ where: entry.where, raw, ...info });
  }
  return warnings;
}

function joinLimited(items, limit) {
  const shown = items.slice(0, limit);
  const rest = items.length - shown.length;
  return `${shown.join("; ")}${rest > 0 ? `; và ${rest} dòng khác` : ""}`;
}

export function formatMstImportWarnings(warnings, limit = LIST_LIMIT) {
  return joinLimited(
    (warnings || []).map((w) => (w.leadingZeroLost
      ? `${w.where}: ${w.raw} → ${w.normalized} (đã thêm số 0 đầu)`
      : `${w.where}: ${w.raw} (nghi sai định dạng)`)),
    limit,
  );
}

/** Trả "" nếu không có MST nghi sai; ngược lại trả nội dung hộp xác nhận "Vẫn lưu"/"Hủy". */
export function buildMstSaveConfirmMessage(entries, limit = LIST_LIMIT) {
  const suspect = collectMstWarnings(entries);
  if (!suspect.length) return "";
  const list = joinLimited(suspect.map((w) => `${w.where}: ${w.raw}`), limit);
  return `Có ${suspect.length} MST nghi sai định dạng: ${list}. MST hợp lệ gồm 10 chữ số, 12 chữ số (hộ kinh doanh, cá nhân), 13 chữ số (MST chi nhánh) hoặc ${NO_TAX_CODE_MST} (không có MST). Chọn "Vẫn lưu" để lưu như đang hiển thị hoặc "Hủy" để sửa lại.`;
}
