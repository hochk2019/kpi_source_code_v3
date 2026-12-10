/**
 * formatUnknownTypeCodes — danh sách mã loại hình cho câu cảnh báo (spec unknown-type-codes R4.5):
 * tối đa 5 mã rồi "và {k} mã khác"; khi có nhiều hơn một mã thì mỗi mã kèm số tờ trong ngoặc.
 * Dùng chung cho khối Việc cần xử lý, kết quả nhập và chuông thông báo.
 *
 * @param {Array<{ code?: string, count?: number }>} items
 * @returns {string}
 */
export function formatUnknownTypeCodes(items) {
  const list = (Array.isArray(items) ? items : []).filter((item) => item && typeof item.code === "string" && item.code);
  if (!list.length) return "";
  const many = list.length > 1;
  const label = (item) => (many ? `${item.code} (${item.count})` : item.code);
  const head = list.slice(0, 5).map(label).join(", ");
  const rest = list.length - 5;
  return rest > 0 ? `${head} và ${rest} mã khác` : head;
}

/**
 * formatUnknownTypeCodesLine — câu cảnh báo đầy đủ "{n} tờ khai có loại hình chưa có trong quy
 * tắc KPI: {codes}" (design mục 5: cùng một câu cho khối Việc cần xử lý và chuông thông báo).
 *
 * @param {Array<{ code?: string, count?: number }>} items
 * @returns {string} rỗng khi không có mã nào
 */
export function formatUnknownTypeCodesLine(items) {
  const list = Array.isArray(items) ? items : [];
  const total = list.reduce((sum, item) => sum + (Number(item?.count) || 0), 0);
  if (total <= 0) return "";
  return `${total} tờ khai có loại hình chưa có trong quy tắc KPI: ${formatUnknownTypeCodes(list)}`;
}

// Copy block chuông thông báo (design mục 5, hàng bell).
export const UNKNOWN_TYPE_CODES_BELL = {
  blockTitle: "Quy tắc KPI",
  linkLabel: "Thêm vào quy tắc",
};
