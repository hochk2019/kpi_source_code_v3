// admin-area-upgrade B4 (design 5.2): helpers dinh dang dung chung cho todo rules.
// - gio Viet Nam co dinh +7 (he thong chi phuc vu gio VN)
// - {n} theo nhom vi-VN (1.234)
// - danh sach ten toi da 3 roi 'và {k} khác'

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** HH:mm dd/mm/yyyy theo gio Asia/Ho_Chi_Minh (copy section 10). */
export function formatVietnamDateTime(at: string | null | undefined): string {
  const date = new Date(at ?? '');
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  return `${pad2(vn.getUTCHours())}:${pad2(vn.getUTCMinutes())} ${pad2(vn.getUTCDate())}/${pad2(vn.getUTCMonth() + 1)}/${vn.getUTCFullYear()}`;
}

/** Nhom nghin kieu vi-VN: 1234 -> 1.234. */
export function formatCount(n: number): string {
  return n.toLocaleString('vi-VN');
}

/** Toi da 3 ten dau, phan du gom thanh 'và {k} khác' (design 5.2). */
export function formatNamesList(names: readonly string[]): string {
  if (names.length <= 3) {
    return names.join(', ');
  }
  return `${names.slice(0, 3).join(', ')} và ${names.length - 3} khác`;
}
