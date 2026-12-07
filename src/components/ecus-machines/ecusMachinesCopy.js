// Mọi câu chữ của tab "Máy tính" (spec ecus-operator-attribution, design 6.1).

export const ECUS_MACHINES_COPY = Object.freeze({
  tabLabel: "Máy tính",
  counts: "{staff} của nhân viên · {shared} máy chung · {external} máy ngoài · {pending} chờ quy đổi",
  search: {
    label: "Tìm máy, nhân viên",
    placeholder: "Tìm máy, nhân viên…",
  },
  filters: {
    groupLabel: "Lọc theo loại máy",
    all: "Tất cả",
    pending: "Chờ quy đổi",
    staff: "Nhân viên",
    shared: "Máy chung",
    external: "Máy ngoài",
  },
  markSuggestedExternal: "Đánh dấu {n} máy gợi ý là máy ngoài",
  markSuggestedExternalDone: "Đã đánh dấu {n} máy là máy ngoài.",
  columns: {
    machine: "Máy",
    kind: "Loại",
    owner: "Người phụ trách",
    declarations90: "Tờ khai 90 ngày",
    lastTransmit: "Truyền gần nhất",
    actions: "Thao tác",
  },
  kinds: {
    staff: "Nhân viên",
    shared: "Máy chung",
    external: "Máy ngoài",
    pending: "Chờ quy đổi",
  },
  owner: {
    fromStart: "từ đầu",
    fromDate: "từ {date}",
    none: "—",
    suggestion: "Gợi ý: {name}",
    suggestionExternal: "Gợi ý: máy ngoài",
    assign: "Gán",
    assignLabel: "Gán máy {pc} cho {name}",
  },
  menu: {
    label: "Thao tác với máy {pc}",
    assign: "Gán cho nhân viên…",
    change: "Đổi người phụ trách từ ngày…",
    external: "Đánh dấu máy ngoài",
    shared: "Đánh dấu máy chung",
    pending: "Đưa về chờ quy đổi",
    history: "Xem lịch sử người phụ trách",
  },
  confirmDropOwners: "Máy {pc} sẽ không còn người phụ trách. Tiếp tục?",
  confirmDropOwnersAction: "Đổi loại máy",
  kindSaved: "Đã đổi loại máy {pc}.",
  dialog: {
    assignTitle: "Gán máy {pc} cho nhân viên",
    changeTitle: "Đổi người phụ trách máy {pc}",
    description: "Tờ khai truyền từ máy này được tính cho người phụ trách vào ngày truyền.",
    staff: "Nhân viên",
    staffPlaceholder: "Chọn nhân viên…",
    from: "Từ ngày",
    fromHintAssign: "Để trống nếu máy thuộc người này từ đầu.",
    fromHintChange: "Người đang phụ trách sẽ kết thúc vào ngày hôm trước.",
    save: "Lưu",
    saving: "Đang lưu…",
    cancel: "Hủy",
    saved: "Đã lưu người phụ trách máy {pc}.",
    needStaff: "Chọn nhân viên phụ trách máy.",
    needFrom: "Chọn ngày bắt đầu của người phụ trách mới.",
  },
  history: {
    title: "Lịch sử người phụ trách máy {pc}",
    empty: "Máy này chưa có người phụ trách nào.",
    range: "{from} – {to}",
    open: "nay",
    close: "Đóng",
  },
  changeOwnerTooEarly: "Ngày đổi phải sau ngày bắt đầu của người đang phụ trách.",
  loading: "Đang tải…",
  empty: "Chưa có máy nào. Máy mới xuất hiện sau lần đồng bộ ECUS tới.",
  emptyFiltered: "Không có máy nào khớp bộ lọc.",
  loadError: "Không tải được danh sách máy: {message}",
  retry: "Tải lại",
});

/** Điền {khóa} trong câu bằng giá trị tương ứng. */
export function fillMachinesCopy(template, values = {}) {
  return String(template ?? "").replace(/\{(\w+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}
