export const HQ_AGENCY_CATALOG_COPY = Object.freeze({
  search: "Tìm theo tên, tên viết tắt hoặc MST",
  add: "Thêm đại lý",
  notice: "{n} đại lý cần bổ sung MST hoặc tên đầy đủ.",
  noticeShowOnly: "Chỉ xem các đại lý này",
  noticeShowAll: "Xem tất cả",
  columns: Object.freeze({
    label: "Tên trên tờ khai",
    fullName: "Tên đại lý",
    taxCode: "MST đại lý",
    usage: "Đang gán",
    actions: "Thao tác",
  }),
  usage: "{n} MST",
  unused: "Chưa gán",
  badge: "Cần bổ sung",
  empty: "Chưa có đại lý nào. Thêm đại lý hoặc nhập danh sách từ Excel.",
  noMatch: "Không có đại lý phù hợp.",
  dialogTitles: Object.freeze({
    add: "Thêm đại lý",
    edit: "Sửa đại lý {label}",
  }),
  fields: Object.freeze({
    taxCode: "MST đại lý",
    fullName: "Tên đại lý",
    shortName: "Tên viết tắt",
  }),
  shortNameHint: "Để trống thì dùng tên rút gọn của tên đại lý.",
  labelPreview: "Tên trên tờ khai: {label}",
  lockedNote: "Đại lý đang gán cho {n} MST nên không đổi được tên trên tờ khai.",
  buttons: Object.freeze({
    add: "Thêm đại lý",
    save: "Lưu",
    cancel: "Hủy",
    saving: "Đang lưu…",
    edit: "Sửa",
    delete: "Xóa",
  }),
  toasts: Object.freeze({
    added: "Đã thêm đại lý {label}",
    saved: "Đã lưu đại lý {label}",
    deleted: "Đã xóa đại lý {label}",
  }),
  deleteTitle: "Xóa đại lý {label}?",
  deleteBody: "Đại lý này chưa gán cho MST nào.",
  deleteConfirm: "Xóa đại lý",
  deleteBlocked: "Đại lý đang gán cho {n} MST. Gỡ đại lý khỏi các MST đó trong tab Gán MST rồi mới xóa được.",
  close: "Đóng",
  loadError: "Không tải được danh mục đại lý.",
  retry: "Thử lại",
});

export function fillAgencyCopy(template, values = {}) {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}
