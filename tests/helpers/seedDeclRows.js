import { updateCachedItem } from '@/lib/storageClient.js';
import { DECL_KEY, getDeclRows, previewDeclRows } from '@/lib/store.js';

// W12: saveDeclRows bị chặn (v4 chỉ ghi qua /api/v4/declarations); test seed cache cục bộ.
export function seedDeclRows(rows) {
  updateCachedItem(DECL_KEY, JSON.stringify(Array.isArray(rows) ? rows : []));
}

// Khóa tờ khai trên hàng đã chuẩn hóa (cùng quy tắc so_tk + hậu tố + nhánh với store).
const declKey = (row) => `${row.so_tk}_${row.so_tk_suffix || ''}_${row.nhanh || ''}`;

// Mô phỏng "máy chủ hợp nhất + client refresh": dùng previewDeclRows (cùng thuật toán diff)
// rồi ghi kết quả hợp nhất vào cache. Trả về summary của preview.
export function mergeDeclRowsViaPreview(incoming) {
  const summary = previewDeclRows(incoming);
  const updatedByKey = new Map(
    summary.samples.updated.map((item) => [declKey(item.after), item.after]),
  );
  const merged = getDeclRows()
    .map((row) => updatedByKey.get(declKey(row)) ?? row)
    .concat(summary.samples.inserted);
  seedDeclRows(merged);
  return summary;
}
