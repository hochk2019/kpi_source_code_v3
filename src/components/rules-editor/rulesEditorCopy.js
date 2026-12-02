// Toàn bộ chữ mới của màn Quy tắc KPI (design 7.2 của spec kpi-reconcile-and-rules).

export const RULE_SET_LIST = {
  title: "Bộ quy tắc",
  add: "Thêm bộ quy tắc",
  activeBadge: "Đang áp dụng",
  unsavedBadge: "Chưa lưu",
  defaultLabel: "Bộ quy tắc mặc định:",
  setDefaultButton: "Đặt bộ đang mở làm mặc định",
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
  editCodes: "Sửa mã loại hình",
  editTiers: "Sửa bậc",
  baseAria: "Điểm cơ bản",
  perItemAria: "Điểm mỗi mục hàng",
};

export const RULE_LICENSE_SECTION = {
  title: "Giấy phép",
  defaultPoints: "Điểm mặc định",
  excludedCodes: "Các mã giấy phép bị loại trừ",
  countLine: (n) => `${n} tờ khai đang có mã bị loại trừ`,
  viewLink: "Xem trong Tờ khai",
};

export const RULE_BONUS_SECTION = {
  title: "Thưởng C/O",
  enabled: "Bật",
  perDeclaration: "Mỗi tờ khai",
  perLine: "Mỗi dòng",
};

export function formatRuleDateOnly(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${date.getFullYear()}`;
}