// Tìm kiếm không dấu cho các ô chọn mã giấy phép / đại lý (R8, design 7.6).

export function foldText(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function filterOptions(options, query) {
  const needle = foldText(query);
  const list = Array.isArray(options) ? options : [];
  if (!needle) return list.slice();
  return list.filter((item) => {
    const fields = [item?.value, item?.label, item?.hint, ...(Array.isArray(item?.keywords) ? item.keywords : [])];
    return fields.some((field) => foldText(field).includes(needle));
  });
}