// Key canonical của server (createDeclarationRowKey): `${so_tk}_${nhanh}`, trim từng phần.
// Ưu tiên row.key nếu có; không dùng getDeclarationKey của client (thêm so_tk_suffix → lệch khi suffix rỗng).
export function getDuplicateMarkKey(row) {
  if (!row || typeof row !== 'object') return '';
  if (typeof row.key === 'string' && row.key.trim()) return row.key.trim();
  const soTk = `${row.so_tk ?? ''}`.trim();
  if (!soTk) return '';
  return `${soTk}_${`${row.nhanh ?? row.branch ?? row.branch_code ?? ''}`.trim()}`;
}

// Áp dấu "đã xem xét trùng" (N6) từ server lên hàng tờ khai. Hàm thuần, không mutate input.
export function applyDuplicateReviewMarks(rows, marks, getKey) {
  if (!Array.isArray(rows)) return [];
  if (!marks || typeof marks !== 'object' || typeof getKey !== 'function') return rows;
  if (Object.keys(marks).length === 0) return rows;

  return rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    const key = getKey(row);
    const mark = key && Object.prototype.hasOwnProperty.call(marks, key) ? marks[key] : null;
    if (!mark || typeof mark !== 'object') return row;
    return {
      ...row,
      duplicate_review_pending: true,
      duplicate_review_note: mark.note ?? '',
      duplicate_review_actor: mark.actor ?? '',
      duplicate_review_updated_at: mark.updatedAt ?? '',
    };
  });
}

// Đọc dấu từ server; lỗi → {} và console.warn, không chặn luồng refresh.
export async function loadDuplicateReviewMarks(readDuplicateMarks) {
  if (typeof readDuplicateMarks !== 'function') return {};
  try {
    const marks = await readDuplicateMarks();
    return marks && typeof marks === 'object' ? marks : {};
  } catch (error) {
    console.warn('Không thể tải dấu xem xét trùng từ server', error);
    return {};
  }
}
