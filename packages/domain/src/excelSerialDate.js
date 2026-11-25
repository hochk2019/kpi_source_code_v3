// Ô ngày dạng số serial của Excel (hệ ngày 1900), dùng chung cho frontend (`mapRow`) và server (`toImportIsoDate`).

// 01/01/2000 và 31/12/2099: ngoài khoảng này ô số không được hiểu là ngày.
const EXCEL_SERIAL_MIN = 36526;
const EXCEL_SERIAL_MAX = 73050;
// Gốc 30/12/1899 đã tính lỗi năm nhuận 1900 của Excel (đúng cho mọi serial > 60).
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;
const SERIAL_TEXT_RE = /^\d+(?:\.\d+)?$/;

const pad2 = (value) => String(value).padStart(2, "0");

/**
 * Số serial Excel → `yyyy-mm-dd`, hoặc `""` khi không phải số serial hoặc ngoài 01/01/2000..31/12/2099.
 * Nhận số hữu hạn hoặc chuỗi chỉ gồm chữ số; phần thập phân (giờ trong ngày) bị bỏ.
 * Tính từ mốc UTC và đọc bằng getter UTC nên không phụ thuộc múi giờ máy.
 */
export function excelSerialToIsoDate(value) {
  let serial = Number.NaN;
  if (typeof value === "number") {
    serial = value;
  } else if (typeof value === "string" && SERIAL_TEXT_RE.test(value.trim())) {
    serial = Number(value.trim());
  }
  if (!Number.isFinite(serial)) return "";
  const day = Math.floor(serial);
  if (day < EXCEL_SERIAL_MIN || day > EXCEL_SERIAL_MAX) return "";
  const date = new Date(EXCEL_EPOCH_UTC + day * DAY_MS);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}
