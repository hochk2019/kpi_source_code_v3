// admin-area-upgrade (design 10): moi cau chu cua trang Quan tri, nguyen van design. Cac muc
// D2-D5 them khoi cua minh vao file nay.

export function fillCopy(template, values = {}) {
  // Khoa co the co dau tieng Viet ({giờ}, {họ tên}) nen khong dung \w.
  return String(template).replace(/\{([^{}]+)\}/g, (match, key) => (key in values ? String(values[key]) : match));
}

// 10.1 Khung trang
export const FRAME = Object.freeze({
  tabs: Object.freeze({
    status: 'Tình trạng hệ thống',
    log: 'Nhật ký',
    access: 'Truy cập',
    accounts: 'Tài khoản',
    backup: 'Sao lưu',
  }),
  tabListLabel: 'Các mục quản trị',
  loading: 'Đang tải…',
  loadError: 'Không tải được dữ liệu. Kiểm tra mạng rồi bấm Tải lại.',
  reload: 'Tải lại',
  empty: 'Không có',
});

// 10.2 Tinh trang he thong
export const STATUS = Object.freeze({
  headlineOk: 'Hệ thống đang chạy bình thường.',
  headlineIncident: 'Có {n} sự cố cần xử lý ngay.',
  todoCount: '{n} việc cần xử lý.',
  updatedAt: 'Cập nhật lúc {giờ}',
  reload: 'Tải lại',
  strip: Object.freeze({
    sync: 'Đồng bộ ECUS',
    syncValue: Object.freeze({
      ok: 'Bình thường',
      failing: 'Lỗi {n} lần',
      never: 'Chưa chạy lần nào',
      off: 'Đang tắt',
      unsupported: 'Không hỗ trợ',
    }),
    syncLast: 'lần cuối {giờ}',
    todos: 'Việc cần xử lý',
    backup: 'Bản sao lưu gần nhất',
    backupNone: 'Chưa có',
    activity: 'Thao tác hôm nay của {n} người',
    declarations: 'Tờ khai đang lưu',
  }),
  todos: Object.freeze({
    title: 'Việc cần xử lý',
    hint: 'Bấm nút để mở đúng trang, đúng bộ lọc',
    incidentBadge: 'Sự cố',
    empty: 'Không có việc nào cần xử lý.',
  }),
  activity: Object.freeze({
    title: 'Hoạt động gần đây',
    viewAll: 'Xem tất cả trong Nhật ký',
  }),
  sources: Object.freeze({
    title: 'Nguồn dữ liệu',
    history: 'Xem lịch sử nhập',
    historyHref: '?tab=import&importTab=history',
    sync: 'Đồng bộ ECUS',
    lastSuccess: 'Lần thành công cuối',
    nextRun: 'Lần chạy kế tiếp',
    head: Object.freeze(['Lần nhập gần đây', 'Nguồn', 'Người chạy', 'Kết quả']),
    sourceLabel: Object.freeze({ file: 'File Excel', ecus: 'ECUS' }),
    failedBadge: 'Lỗi',
  }),
  database: Object.freeze({
    title: 'Kho dữ liệu',
    connection: 'Kết nối',
    connectionOk: 'Bình thường, trả lời trong {n} mili giây',
    connectionFail: 'Không kết nối được',
    size: 'Dung lượng',
    stored: 'Đang lưu',
    storedValue: '{a} tờ khai, {b} phiếu điểm, {c} MST, {d} nhân viên',
    accounts: 'Tài khoản',
    accountsValue: '{a} đang dùng, {b} bị khóa',
    response: 'Tốc độ phản hồi',
    responseValue: 'Trung bình {a} mili giây, chậm nhất {b} mili giây trong 1 giờ qua',
    responseNone: 'Chưa có số liệu',
    publicViewer: 'Xem không cần đăng nhập',
    publicViewerOn: 'Đang bật, khách xem được báo cáo và danh sách, không sửa được gì',
    publicViewerOff: 'Đang tắt',
  }),
  tech: Object.freeze({
    summary: 'Thông tin kỹ thuật (cho người cài đặt)',
    schemaVersion: 'Phiên bản cấu trúc dữ liệu',
    startedAt: 'Máy chủ chạy từ',
  }),
  partRow: 'Không đọc được phần này. Bấm Tải lại.',
  check: Object.freeze({
    run: 'Kiểm tra lại dữ liệu',
    running: 'Đang kiểm tra…',
    done: 'Đã kiểm tra xong dữ liệu.',
  }),
});

// 10.3 Nhat ky
export const LOG = Object.freeze({
  searchPlaceholder: 'Tìm số tờ khai, MST, tên người, việc đã làm…',
  everyArea: 'Mọi khu vực',
  everyActor: 'Mọi người',
  ranges: Object.freeze({
    today: 'Hôm nay',
    '7d': '7 ngày qua',
    '30d': '30 ngày qua',
    custom: 'Chọn khoảng ngày…',
  }),
  clearFilters: 'Xóa bộ lọc',
  downloadCsv: 'Tải CSV',
  loadMore: 'Tải thêm',
  head: Object.freeze(['Thời gian', 'Người thực hiện', 'Khu vực', 'Việc đã làm', 'Đối tượng']),
  empty: 'Không có dòng nào khớp bộ lọc.',
  footer: 'Đang hiện {n} dòng mới nhất khớp bộ lọc. Nhật ký do máy chủ ghi, không ai sửa hay xóa được.',
  areas: Object.freeze({
    declarations: 'Tờ khai',
    mst: 'Gán MST',
    teams: 'Tổ đội',
    rules: 'Quy tắc KPI',
    adjustments: 'Điểm cộng trừ',
    import: 'Nhập dữ liệu',
    export: 'Xuất báo cáo',
    accounts: 'Tài khoản',
    access: 'Truy cập',
    backup: 'Sao lưu',
  }),
  aria: Object.freeze({
    area: 'Khu vực',
    actor: 'Người thực hiện',
    range: 'Khoảng thời gian',
    from: 'Từ ngày',
    to: 'Đến ngày',
  }),
  detail: Object.freeze({
    closeAria: 'Đóng chi tiết',
    actionHeading: 'Việc đã làm',
    changesHeading: 'Chi tiết thay đổi',
    factTime: 'Thời gian',
    factActor: 'Người thực hiện',
    factSubject: 'Đối tượng',
    noSubject: 'Không có',
    changesHead: Object.freeze(['Mục', 'Trước', 'Sau']),
    noChanges: 'Không có chi tiết thay đổi.',
    openSubject: 'Mở {đối tượng}',
    viewActor: 'Xem mọi việc của {người}',
    notFound: 'Không tìm thấy mục nhật ký.',
  }),
});
