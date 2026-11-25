/**
 * Bảng ô ngày dạng số serial Excel (cng-q2t), dùng chung cho test frontend (`mapRow`) và server (`toImportIsoDate`).
 * `''` = không phải ngày (ngoài 01/01/2000..31/12/2099 hoặc không phải số serial), vẫn báo `invalid_date`.
 */
export const EXCEL_SERIAL_DATE_CASES = [
  [46208, "2026-07-05"],
  [46208.5, "2026-07-05"],
  ["46208", "2026-07-05"],
  ["46208.5", "2026-07-05"],
  [36526, "2000-01-01"],
  [73050, "2099-12-31"],
  [45658, "2025-01-01"],
  [45716, "2025-02-28"],
  [45717, "2025-03-01"],
  [46081, "2026-02-28"],
  [36525, ""],
  [73051, ""],
  [0, ""],
  [-5, ""],
  ["abc", ""],
];
