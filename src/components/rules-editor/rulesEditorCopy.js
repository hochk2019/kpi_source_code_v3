// Toàn bộ chữ mới của màn Quy tắc KPI (design 7.2 của spec kpi-reconcile-and-rules).

export const RULE_SET_LIST = {
  title: "Bộ quy tắc",
  add: "Thêm bộ quy tắc",
  activeBadge: "Mặc định",
  unsavedBadge: "Chưa lưu",
  defaultLabel: "Bộ quy tắc mặc định:",
  setDefaultButton: "Đặt làm mặc định",
  selectAria: "Chọn bộ quy tắc",
};

export const RULES_GENERAL_INFO = {
  name: "Tên",
  note: "Ghi chú",
  applyFrom: "Áp dụng từ ngày",
  version: (n, date) => `Phiên bản ${n} · lưu ${date}`,
};

export const RULE_GROUPS_TABLE = {
  sectionTitle: "Nhóm loại hình",
  colGroup: "Nhóm",
  colCodes: "Mã loại hình",
  colBase: "Cơ bản",
  colPerItem: "Mỗi mục hàng",
  colTiers: "Bậc",
  noCodes: "Chưa có mã",
  moreCodes: (n) => `+${n} mã`,
  tiersCount: (n) => `${n} bậc`,
  addTier: "Thêm bậc",
  editCodes: "Sửa mã loại hình",
  editTiers: "Sửa bậc",
  baseAria: "Điểm cơ bản",
  perItemAria: "Điểm mỗi mục hàng",
  hintBase: "Cộng một lần cho mỗi tờ khai thuộc nhóm này.",
  hintPerItem: "Nhân với số mục hàng của tờ khai. Để 0 khi nhóm tính theo bậc.",
  hintTiers: "Điểm cộng theo số mục hàng; chỉ áp dụng khi ô Mỗi mục hàng là 0.",
  ownedBy: (title) => "Đang ở " + title,
  addGroup: "Thêm nhóm",
  addGroupAria: "Thêm nhóm loại hình",
  titleAria: "Tên nhóm",
  descriptionAria: "Mô tả nhóm",
  titlePlaceholder: "Tên nhóm",
  descriptionPlaceholder: "Mô tả ngắn",
};

export const RULE_LICENSE_SECTION = {
  title: "Giấy phép",
  defaultPoints: "Điểm mặc định",
  excludedCodes: "Mã loại trừ chung",
  excludedCodesTooltip: "Mã bị loại trừ",
  hintDefaultPoints: "Điểm cho mỗi mã giấy phép được tính; không áp dụng cho mã có điểm riêng hoặc mã bị loại trừ.",
  hintCodePoints: "Điểm riêng của mã này, thay cho điểm mặc định.",
  countLine: (n) => `${n.toLocaleString("vi-VN")} tờ khai đang có mã bị loại trừ`,
  viewLink: "Xem trong Tờ khai",
};

export const RULE_BONUS_SECTION = {
  title: "Thưởng C/O",
  enabled: "Bật",
  perDeclaration: "Mỗi tờ khai",
  perLine: "Mỗi dòng",
  hintPerDeclaration: "Cộng một lần cho mỗi tờ khai có C/O hợp lệ.",
};

export const RULE_CHANNEL_SECTION = {
  title: "Cộng điểm theo phân luồng",
  enabled: "Bật",
  xanh: "Luồng xanh",
  vang: "Luồng vàng",
  do: "Luồng đỏ",
  hint: "Điểm cộng thêm cho mỗi tờ khai theo luồng hải quan. Để 0 nếu không cộng. Tờ khai chưa có thông tin luồng không được cộng.",
};

export const RULES_WARNINGS = {
  title: "Cảnh báo cấu hình",
};

// spec unknown-type-codes R4.3: khối mã loại hình chưa có trong quy tắc đầu trang Quy tắc KPI.
export const UNKNOWN_TYPE_CODES = {
  title: "Loại hình chưa có trong quy tắc KPI",
  chooseGroup: "Chọn nhóm",
  addToGroup: "Thêm vào nhóm",
  addedLine: (code, groupTitle) => `${code}: đã thêm vào ${groupTitle}, bấm Lưu để áp dụng.`,
};

export const EDIT_MODE = {
  enter: "Chỉnh sửa",
  exit: "Xong",
  viewingHint: "Đang ở chế độ xem. Bấm Chỉnh sửa để thay đổi.",
  editingHint: "Đang chỉnh sửa bộ quy tắc.",
};

export const RULE_SAVE_BAR = {
  noChanges: "Chưa có thay đổi",
  changesCount: (n) => `${n} thay đổi chưa lưu`,
  viewChanges: "Xem thay đổi",
  undo: "Hoàn tác",
  save: "Lưu",
  more: "Thao tác khác",
  exportCurrent: "Xuất bộ đang mở",
  importCurrent: "Nhập vào bộ đang mở",
  exportAll: "Xuất quy tắc (sao lưu)",
  importAll: "Khôi phục từ file sao lưu",
  delete: "Xóa bộ quy tắc",
  deleteInForceTitle: "Hãy đặt bộ khác làm mặc định trước khi xóa bộ đang áp dụng.",
};

export const RULE_TIMELINE_SECTION = {
  title: "Lịch áp dụng",
};

export const RULE_HISTORY_PANEL = {
  title: "Lịch sử phiên bản",
  filterAria: "Lọc theo bộ quy tắc",
  filterAll: "Tất cả",
  colTime: "Thời điểm",
  colRuleSet: "Bộ quy tắc",
  colVersion: "Phiên bản",
  colActor: "Người lưu",
  colAction: "Thao tác",
  colChanges: "Thay đổi",
  changesCount: (n) => `${n} thay đổi`,
  noChanges: "Không đổi",
  firstVersion: "Bản đầu tiên",
  viewChanges: "Xem thay đổi",
  hideChanges: "Thu gọn",
  restore: "Khôi phục",
  restoring: "Đang khôi phục…",
  refresh: "Làm mới",
  loading: "Đang tải…",
  empty: "Chưa có ghi nhận lịch sử nào.",
};

export const RULE_CHANGES_DIALOG = {
  title: "Thay đổi chưa lưu",
  colField: "Mục",
  colBefore: "Trước",
  colAfter: "Sau",
  empty: "Không có thay đổi nào.",
  close: "Đóng",
};

export const RULE_IMPACT_DIALOG = {
  title: "Xem tác động trước khi lưu",
  dateLabel: "Áp dụng từ ngày",
  description: "KPI tính trên các tờ khai đang có trong trình duyệt, theo bộ đã lưu và bản đang sửa.",
  byStaff: "Theo nhân viên",
  byTeam: "Theo tổ",
  colName: "Nhân viên",
  colTeam: "Tổ",
  colCount: "Số tờ",
  colBefore: "Trước",
  colAfter: "Sau",
  colDiff: "Chênh lệch",
  noRows: "Chưa có tờ khai nào trong trình duyệt.",
  previewLoading: "Đang xem trước phần đối chiếu giấy phép…",
  back: "Quay lại",
  confirm: "Lưu và áp dụng",
  setDefaultConfirm: "Đặt làm mặc định",
};

export function formatRuleNumber(value) {
  return String(value ?? 0).replace(".", ",");
}

export function formatRuleDiff(value) {
  const text = formatRuleNumber(value);
  return value > 0 ? `+${text}` : text;
}

export function formatRuleDateOnly(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${date.getFullYear()}`;
}

// Ngày yyyy-mm-dd (ô type=date) sang dd/mm/yyyy cho câu cảnh báo (design 6.2).
export function formatYmdDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

// Cảnh báo của hộp thoại lưu bộ đang áp dụng (design 6.2 spec kpi-date-effective-scoring).
export const RULE_IMPACT_WARNINGS = {
  rowsChanged: (count, ymd) => `Điểm KPI của ${count} tờ khai từ ${formatYmdDate(ymd)} đến nay sẽ thay đổi.`,
  supersede: (ymd) => `Lần lưu này thay quy tắc đang áp dụng từ ${formatYmdDate(ymd)}.`,
  future: (ymd) => `Quy tắc mới bắt đầu tính từ ${formatYmdDate(ymd)}; trước ngày đó giữ quy tắc hiện tại.`,
};

// Hộp thoại hỏi "Áp dụng từ ngày" cho các lệnh ghi khác của bộ đang áp dụng
// (design 6.3 spec kpi-date-effective-scoring): khôi phục phiên bản, nhập JSON, khôi phục toàn bộ.
export const RULE_EFFECTIVE_DATE_DIALOG = {
  dateLabel: "Áp dụng từ ngày",
  cancel: "Hủy",
  restoreVersion: {
    title: "Khôi phục phiên bản của bộ đang áp dụng",
    description: (name, version) => `Khôi phục phiên bản ${version} của ${name}. Tờ khai từ ngày áp dụng trở đi sẽ tính theo phiên bản này.`,
    confirm: "Khôi phục",
  },
  importCurrent: {
    title: "Nhập vào bộ đang áp dụng",
    description: "Dữ liệu trong file sẽ thay thế nội dung bộ đang áp dụng. Tờ khai từ ngày áp dụng trở đi sẽ tính theo nội dung mới.",
    confirm: "Nhập",
  },
  restoreCollection: {
    title: "Khôi phục toàn bộ bộ quy tắc",
    description: "Khôi phục toàn bộ bộ quy tắc từ file sẽ ghi đè dữ liệu hiện tại. Tờ khai từ ngày áp dụng trở đi sẽ tính theo bộ trong file.",
    confirm: "Khôi phục",
  },
};
export const RULE_TEST_WORKSPACE = {
  pickedTitle: "Thử với tờ khai đã lưu",
  manualTitle: "Thử nhập tay",
  pickPlaceholder: "Chọn tờ khai",
  pickSearch: "Tìm số tờ khai, MST hoặc tên công ty",
  pickEmpty: "Không tìm thấy tờ khai.",
  pickHeading: "Tờ khai đã lưu",
  colSaved: "Bản đã lưu",
  colDraft: "Bản đang sửa",
  colSavedInForce: "Điểm hiện tại (theo ngày tờ khai)",
  colDraftInForce: "Điểm theo bản đang sửa",
  rowBase: "Cơ bản và mục hàng",
  rowLicenses: "Giấy phép",
  rowCo: "C/O",
  rowTotal: "Tổng",
  pickOne: "Chọn một tờ khai để xem điểm.",
  labelType: "Loại hình",
  labelItems: "Tổng số mục hàng",
  labelLicenses: "Mã giấy phép (phẩy)",
  labelAgency: "Đại lý HQ",
  labelHasCo: "Có C/O",
  labelCoLines: "Số dòng áp C/O",
  licensesPlaceholder: "Ví dụ: ZB02,ZB03",
  agencySearch: "Tìm đại lý",
};
