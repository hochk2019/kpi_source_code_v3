import { OPERATOR_COPY } from "./operator/operatorCopy.js";

// Mọi câu tiếng Việt người dùng nhìn thấy trên trang Tờ khai (design 7.8, nguyên văn).
// Component chỉ lấy chữ từ đây, không viết câu trong JSX. Chỗ cần chèn giá trị dùng <khoá>
// rồi fillCopy — cùng cơ chế với pointSlipsCopy (design ghi {m}/{yyyy}, đổi thành <m>/<yyyy>
// cho một cơ chế duy nhất).

/** Thay <khoá> trong template bằng values[khoá]; khoá thiếu thì thành chuỗi rỗng. */
export function fillCopy(template, values = {}) {
  return String(template).replace(/<([a-zA-Z]+)>/g, (_, key) => (values[key] ?? "").toString());
}

// period: "Tháng {m}/{yyyy}", "Tháng trước", "Tháng sau", "Khoảng ngày…", "Mọi thời gian"
export const PERIOD = {
  monthLabel: "Tháng <m>/<yyyy>",
  prevMonth: "Tháng trước",
  nextMonth: "Tháng sau",
  prevQuarter: "Quý trước",
  nextQuarter: "Quý sau",
  prevYear: "Năm trước",
  nextYear: "Năm sau",
  customRange: "Khoảng ngày…",
  allTime: "Mọi thời gian",
  // Bộ chọn kỳ (Lan yêu cầu 2026-12-07)
  pickerTitle: "Chọn kỳ",
  pickerAria: "Chọn kỳ, đang xem <label>",
  quickTitle: "Lọc nhanh",
  rangeTitle: "Khoảng ngày",
  from: "Từ ngày",
  to: "Đến ngày",
  apply: "Áp dụng khoảng ngày",
};

// searchPlaceholder / searchAllDates
export const SEARCH = {
  placeholder: "Tìm số tờ khai, MST, công ty…",
  allDates: "Đang tìm trong mọi thời gian.",
};

// strip: accessible name "Lọc: {nhãn}"
export const STRIP = {
  total: "<n> tờ khai",
  noStaff: "<n> chưa gán nhân viên",
  noTeam: "<n> chưa gán tổ",
  stale: "<n> cần đối chiếu",
  late: "<n> về muộn",
  unreviewed: "<n> chưa rà soát",
  mismatch: OPERATOR_COPY.strip.mismatch,
  pendingMachine: OPERATOR_COPY.strip.pendingMachine,
  filterAria: "Lọc: <label>",
};

// filters
export const FILTERS = {
  staff: "Nhân viên",
  team: "Tổ",
  type: "Loại hình",
  hq: "Cơ quan hải quan",
  hqUnknown: "Chưa rõ chi cục",
  kind: "Nhập và xuất",
  kindImport: "Nhập khẩu",
  kindExport: "Xuất khẩu",
  menu: "Bộ lọc",
  menuCount: "Bộ lọc · <n>",
  removeChip: "Bỏ lọc <label>",
  all: "Tất cả",
  unassigned: "Chưa gán",
  hasCO: "Có C/O",
  duplicate: "Trùng số",
  reviewed: "Đã rà soát",
  clear: "Xoá bộ lọc",
};

// columns
export const NUMBER = {
  firstFiling: "Khai lần đầu",
  amendment: "Khai sửa đổi, bổ sung lần <n>",
};

export const COLUMNS = {
  date: "Ngày",
  number: "Số tờ khai",
  company: "Công ty",
  type: "Loại hình",
  channel: "Luồng",
  items: "Mục hàng",
  license: "Giấy phép",
  co: "C/O",
  staff: "Nhân viên",
  agency: "Đại lý",
  points: "Điểm",
  status: "Trạng thái",
};

// badges
export const BADGES = {
  reviewed: "Đã rà soát",
  late: "Về muộn",
  stale: "Cần đối chiếu",
  duplicate: "Trùng số",
  deleted: "Đã xoá",
};

// footer
export const FOOTER = {
  range: "<a>–<b> trong <total> tờ khai",
  perPage: "<n> mỗi trang",
  pageOf: "Trang <p>/<pages>",
  prevPage: "Trang trước",
  nextPage: "Trang sau",
};

// empty states và lỗi tải
export const EMPTY = {
  month: "Tháng <m>/<yyyy> chưa có tờ khai.",
  monthJump: "Xem tháng trước",
  period: "<label> chưa có tờ khai.",
  quarterJump: "Xem quý trước",
  yearJump: "Xem năm trước",
  monthImport: "Nhập dữ liệu",
  filtered: "Không có tờ khai nào khớp bộ lọc.",
  clearFilters: "Xoá bộ lọc",
  loadError: "Không tải được danh sách tờ khai. Kiểm tra kết nối rồi bấm Tải lại.",
  reload: "Tải lại",
};

// panel tabs
export const PANEL = {
  tabInfo: "Thông tin",
  tabKpi: "Điểm KPI",
  tabHistory: "Lịch sử",
  channel: "Phân luồng",
  deleteOne: "Xoá tờ khai",
  licenseCount: "Số giấy phép",
  excludedTitle: "Bị loại theo quy tắc",
};

// save / locked / lateNote
export const SAVE = {
  button: "Lưu thay đổi",
  saving: "Đang lưu…",
  done: "Đã lưu thay đổi.",
  undo: "Hoàn tác",
  error: "Không lưu được: <reason>.",
  lateNote: "Về muộn: thêm vào hệ thống ngày <date>, sau khi tháng <m>/<yyyy> đã chốt.",
};

// reconcileStates
export const RECONCILE = {
  none: "Không có giấy phép",
  current: "Đã đối chiếu theo quy tắc hiện hành",
  stale: "Cần đối chiếu lại",
  manual: "Đã chỉnh tay",
  frozen: "Giữ theo quy tắc cũ",
};

// kpi
export const KPI = {
  title: "Điểm KPI của tờ khai",
  ruleSet: "Theo bộ quy tắc: <name>",
  pendingClassification: "Chờ phân loại: loại hình <code> chưa có trong quy tắc KPI nên phần điểm loại hình đang là 0.",
  countOnly: "Tờ khai do quản lý làm: chỉ đếm số tờ, không tính điểm KPI.",
};

// slips
export const SLIPS = {
  title: "Phiếu điểm liên quan",
  empty: "Chưa có phiếu điểm nào gắn với tờ khai này.",
  add: "Thêm phiếu điểm",
  declarationPointsDeducted: "Điểm của tờ khai bị trừ: <points>",
};

// history
export const HISTORY = {
  empty: "Chưa có thay đổi nào được ghi lại.",
  guest: "Đăng nhập để xem lịch sử thay đổi.",
};

// bulk
export const BULK = {
  selected: "Đã chọn <n> tờ khai",
  selectAll: "Chọn tất cả <total> tờ khớp bộ lọc",
  clear: "Bỏ chọn",
  assignStaff: "Gán nhân viên",
  assignAgency: "Gán đại lý",
  review: "Đánh dấu đã rà soát",
  unreview: "Bỏ rà soát",
  reconcile: "Đối chiếu giấy phép",
  delete: "Xoá",
  limit: "Mỗi lần xử lý tối đa 500 tờ khai. Hãy lọc hẹp hơn.",
};

// assign dialog
export const ASSIGN = {
  title: "Gán nhân viên cho <n> tờ khai",
  titleAgency: "Gán đại lý cho <n> tờ khai",
  staffLabel: "Nhân viên",
  agencyLabel: "Đại lý",
  unassign: "Bỏ gán",
  teamNote: "Tổ được lấy theo ngày của từng tờ khai.",
  confirm: "Gán cho <n> tờ khai",
  cancel: "Huỷ",
};

// bulkResult / review / delete
export const RESULT = {
  assigned: "Đã gán <changed> tờ khai.",
  assignedKept: " Giữ nguyên <unchanged> tờ không đổi, <locked> tờ đã rà soát.",
  assignedFailed: " Không gán được <failed> tờ.",
  reviewed: "Đã đánh dấu rà soát <n> tờ khai.",
  unreviewed: "Đã bỏ rà soát <n> tờ khai.",
  deleteTitle: "Xoá <n> tờ khai?",
  deleteBody: "Tờ khai đã xoá vẫn khôi phục được trong Công cụ › Hiện tờ khai đã xoá.",
  deleteReason: "Lý do (không bắt buộc)",
  deleteConfirm: "Xoá <n> tờ khai",
  deleted: "Đã xoá <n> tờ khai.",
  deletedPartial: "Đã xóa <done> tờ. Còn <locked> tờ đã khóa.",
  deleteBlockedReviewed: "Tờ khai đã rà soát, không thể xoá.",
  restore: "Khôi phục",
  restored: "Đã khôi phục tờ khai.",
};

/** Phản hồi POST /imports/delete: có thể là `{ ok, result }` hoặc chỉ `result`. */
export function normalizeDeleteResult(response) {
  if (response?.result && typeof response.result === "object") return response.result;
  return response && typeof response === "object" ? response : {};
}

/** Số tờ đã xoá thực tế và tờ bị khoá rà soát từ máy chủ. */
export function deleteResultMessage(resultLike) {
  const result = normalizeDeleteResult(resultLike);
  const done = Number(result.done) || 0;
  const locked = Number(result.reviewLocked) || 0;
  if (done > 0 && locked > 0) return fillCopy(RESULT.deletedPartial, { done, locked });
  if (done > 0) return fillCopy(RESULT.deleted, { n: done });
  if (locked > 0) return RESULT.deleteBlockedReviewed;
  return fillCopy(RESULT.deleted, { n: 0 });
}

/** Giữ các key chưa bị xoá (khoá rà soát, không tìm thấy, …) sau lệnh xoá hàng loạt. */
export function keysKeptAfterDelete(keys, response) {
  const result = normalizeDeleteResult(response);
  const outcomes = Array.isArray(result.outcomes) ? result.outcomes : null;
  if (!outcomes) return [];
  const removed = new Set(outcomes.filter((item) => item.outcome === "done").map((item) => item.key));
  return keys.filter((key) => !removed.has(key));
}

// tools / presets
export const TOOLS = {
  menu: "Công cụ",
  showDeleted: "Hiện tờ khai đã xoá",
  hideDeleted: "Ẩn tờ khai đã xoá",
  reloadList: "Tải lại danh sách",
  exportExcel: "Xuất Excel",
  exporting: "Đang xuất <done>/<total>…",
  exportOverLimit: "Danh sách có <total> tờ khai, vượt giới hạn 20.000 tờ mỗi lần xuất. Hãy chọn kỳ ngắn hơn.",
  exportDone: "Đã xuất <total> tờ khai ra Excel.",
  exportWhileLoading: "Danh sách đang tải, vui lòng đợi xong rồi xuất lại.",
  exportCountShort: "Xuất không đủ: cần <total> tờ, chỉ đọc được <done>.",
  exportDuplicateRows: "Xuất bị trùng dòng trong danh sách; hãy tải lại rồi thử lại.",
};

export const PRESETS = {
  title: "Bộ lọc đã lưu",
  saveCurrent: "Lưu bộ lọc hiện tại…",
  name: "Tên bộ lọc",
  save: "Lưu bộ lọc",
  delete: "Xoá bộ lọc đã lưu",
  deleteConfirm: "Bấm lại để xoá",
  cancel: "Huỷ",
  empty: "Chưa có bộ lọc nào.",
};

// sync.* (design 6.6 + 7.8)
export const SYNC = {
  ok: "Đồng bộ ECUS: lần gần nhất <last> · kế tiếp <next>",
  running: "Đang đồng bộ ECUS…",
  failing: "Đồng bộ ECUS đang lỗi (<n> lần). Lần thành công gần nhất <last>.",
  off: "Đồng bộ tự động đang tắt.",
  offLink: "Bật trong Cấu hình nguồn",
  never: "Đồng bộ tự động đã bật, chưa chạy lần nào.",
  unsupported: "Đồng bộ tự động cần máy chủ chạy PostgreSQL.",
  run: "Đồng bộ ngay",
  runStarted: "Đã bắt đầu đồng bộ.",
  runBusy: "Đang có một lượt đồng bộ chạy. Chờ lượt này xong rồi thử lại.",
  unresolved: "<n> tờ khai có trong ECUS nhưng không lấy được: <list>.",
};

// block "Đồng bộ tờ khai" trong chuông thông báo (design 7.7 bullet 3)
export const SYNC_BELL = {
  blockTitle: "Đồng bộ tờ khai",
  viewLate: "Xem tờ khai về muộn",
  openSettings: "Mở Cấu hình nguồn",
  ack: "Đã xem",
  lateHref: "?tab=import&importTab=list&range=all&flags=late",
  settingsHref: "?tab=import&importTab=settings&importSection=filters",
};
