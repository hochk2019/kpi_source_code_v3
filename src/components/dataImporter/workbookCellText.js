const pad = (n) => String(n).padStart(2, "0");

/**
 * Chuẩn hóa chữ hiển thị (`w`) của ô số trong sheet: đọc `raw:false` lấy chữ hiển thị như `m/d/yy`
 * hoặc `1.05123E+11`, nên ô ngày được đổi thành `yyyy-mm-dd` và ô số nguyên General giữ đủ chữ số.
 * Workbook phải đọc với `cellNF: true`; không dùng `cellDates` (lệch ngày trên UTC+7, xem `review.md` câu 2).
 */
export function normalizeWorkbookCellText(sheet, xlsx) {
  if (!sheet || typeof sheet !== "object") return sheet;
  const ssf = xlsx?.SSF;
  for (const address of Object.keys(sheet)) {
    if (address.startsWith("!")) continue;
    const cell = sheet[address];
    if (!cell || typeof cell !== "object" || cell.t !== "n" || !Number.isFinite(cell.v)) continue;
    const format = typeof cell.z === "string" ? cell.z : "";
    if (format && typeof ssf?.is_date === "function" && ssf.is_date(format)) {
      const parts = typeof ssf.parse_date_code === "function" ? ssf.parse_date_code(cell.v) : null;
      if (parts && parts.y && parts.m && parts.d) cell.w = `${parts.y}-${pad(parts.m)}-${pad(parts.d)}`;
      continue;
    }
    if ((!format || format === "General") && Number.isInteger(cell.v)) cell.w = String(cell.v);
  }
  return sheet;
}
