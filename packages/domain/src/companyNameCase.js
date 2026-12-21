// Tên công ty lấy từ ECUS hay bị lỗi chữ hoa trộn: chữ có dấu không được viết hoa ("CôNG TY").
// Tên có chữ hoa ASCII mà không có chữ thường ASCII nào là tên vốn viết hoa toàn bộ: viết hoa nốt chữ có dấu.
// Tên viết thường/hoa đầu từ ("Công ty ở Hà Nội") giữ nguyên. Cùng quy tắc với migration 032 (spec agency-machine-triage T5).
export function fixMixedUpperCase(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (!/[A-Z]/.test(text) || /[a-z]/.test(text)) return text;
  return text.toUpperCase();
}
