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
};
