/**
 * Toàn bộ chữ của nhóm đối chiếu giấy phép trên giao diện.
 * Mọi module reconcile đọc chữ từ đây, không hardcode rải rác.
 */
export const RECONCILE_COPY = {
  columnTitle: 'Đối chiếu',
  filterChip: 'Cần đối chiếu lại',
  cardLabel: 'Cần đối chiếu lại',
  states: {
    stale: { text: 'Cần đối chiếu lại' },
    current: { text: 'Đã đối chiếu' },
    frozen: {
      text: 'Đã đối chiếu',
      title: 'Giữ theo quy tắc trước (đã rà soát hoặc trước ngày áp dụng)',
    },
    manual: {
      text: 'Đã đối chiếu',
      small: 'Sửa tay',
      title: 'Giấy phép đã sửa tay; không tự đối chiếu lại',
    },
    none: { text: '—', ariaLabel: 'Không có giấy phép' },
  },
  dialog: {
    title: 'Đối chiếu lại giấy phép',
    menuItem: 'Đối chiếu lại kỳ này',
    menuItemTitle: 'Đối chiếu lại giấy phép theo bộ quy tắc đang áp dụng cho các tờ khai trong kỳ đang lọc',
    everyDate: 'Mọi ngày',
    rangeSeparator: '–',
    periodLine: 'Kỳ: {range} · Bộ quy tắc: {rule}',
    keysLine: '{n} tờ khai đã chọn · Bộ quy tắc: {rule}',
    loadingPreview: 'Đang xem trước…',
    nothingToDo: 'Không có tờ khai nào cần cập nhật trong lựa chọn này.',
    changeLine: '{changed} tờ khai sẽ đổi mã hoặc số giấy phép · {current} tờ đã đúng',
    keepLine: 'Giữ nguyên: {reviewed} đã rà soát · {manual} đã sửa tay · {noSource} không có mã',
    keepLineFrozen: ' · {frozen} trước ngày áp dụng',
    includeManual: 'Đối chiếu lại cả {n} tờ đã sửa tay giấy phép',
    emptyMark: '—',
    andOthers: 'và {n} tờ khác',
    colDeclaration: 'Số tờ khai',
    colDate: 'Ngày',
    colExcluded: 'Mã không tính trước → sau',
    colCount: 'GP trước → sau',
    cancel: 'Để nguyên',
    close: 'Đóng',
    retry: 'Thử lại',
    apply: 'Đối chiếu lại {n} tờ',
    applying: 'Đang đối chiếu…',
    toastChanged: 'Đã đối chiếu lại {n} tờ khai.',
    toastStampedOnly: 'Đã ghi nhận đối chiếu cho {n} tờ khai, không tờ nào đổi số giấy phép.',
  },
};

/** Điền chỗ trống {key} trong câu copy; giá trị thiếu để nguyên chỗ trống. */
export function fillReconcileCopy(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (match, key) =>
    values && values[key] !== undefined && values[key] !== null ? String(values[key]) : match,
  );
}
