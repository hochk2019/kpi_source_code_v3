// Ngày yyyy-mm-dd theo múi giờ LOCAL của người dùng (VN UTC+7).
// new Date().toISOString() là giờ UTC — trước 7h sáng giờ VN sẽ trả ngày HÔM QUA (cng-9gl),
// làm tên file export và giá trị mặc định của date input sai lệch một ngày.
export function localIsoDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
