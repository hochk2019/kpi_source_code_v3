// admin-area-upgrade A2: nhãn, mô tả và nhóm của 17 khóa quyền — nguyên văn design 3.1.
// File này là nguồn duy nhất; accountManagerPermissions.js (trang cũ) re-export tới D6.

export const PERMISSION_GROUPS = Object.freeze([
  'Tờ khai',
  'Tổ chức',
  'KPI',
  'Báo cáo',
  'Quản trị',
]);

export const PERMISSION_DETAILS = Object.freeze({
  importUpload: {
    label: 'Tải file Excel tờ khai',
    description: 'Tải file lên, xem trước và nhập vào hệ thống.',
    category: 'Tờ khai',
  },
  importEdit: {
    label: 'Sửa và gán tờ khai',
    description: 'Sửa tay từng tờ khai, kể cả tờ đã rà soát; gán nhân viên hàng loạt cho tờ chưa rà soát.',
    category: 'Tờ khai',
  },
  syncManage: {
    label: 'Đồng bộ ECUS',
    description: 'Chạy đồng bộ ECUS và đổi cài đặt đồng bộ.',
    category: 'Tờ khai',
  },
  alertsManage: {
    label: 'Rà soát tờ khai và xử lý cảnh báo',
    description: 'Đánh dấu đã rà soát, xử lý tờ khai thiếu dữ liệu.',
    category: 'Tờ khai',
  },
  mstEdit: {
    label: 'Sửa gán MST và đại lý',
    description: 'Gán doanh nghiệp, đại lý hải quan cho nhân viên.',
    category: 'Tổ chức',
  },
  teamsEdit: {
    label: 'Sửa tổ đội',
    description: 'Thêm, chuyển tổ, cho nghỉ nhân viên.',
    category: 'Tổ chức',
  },
  rulesEdit: {
    label: 'Sửa quy tắc KPI',
    description: 'Cho phép quản trị viên đổi cách tính điểm và mốc áp dụng.',
    category: 'KPI',
  },
  adjustSubmit: {
    label: 'Gửi phiếu điểm',
    description: 'Tạo phiếu điểm cộng trừ.',
    category: 'KPI',
  },
  adjustApprove: {
    label: 'Duyệt phiếu điểm',
    description: 'Duyệt hoặc từ chối phiếu điểm.',
    category: 'KPI',
  },
  adjustOverridePoints: {
    label: 'Ghi đè điểm chuẩn',
    description: 'Nhập điểm khác mức chuẩn của loại phiếu.',
    category: 'KPI',
  },
  adjustManageTypes: {
    label: 'Quản lý danh mục phiếu điểm',
    description: 'Đổi tên, thêm, ngừng dùng hoặc xoá loại phiếu và nhóm; khôi phục phiên bản danh mục.',
    category: 'KPI',
  },
  reportsExport: {
    label: 'Xuất báo cáo',
    description: 'Tải báo cáo KPI ra Excel.',
    category: 'Báo cáo',
  },
  reportsSchedule: {
    label: 'Đặt lịch gửi báo cáo',
    description: 'Tạo, sửa và xóa lịch gửi báo cáo.',
    category: 'Báo cáo',
  },
  dataHealthView: {
    label: 'Xem tình trạng hệ thống',
    description: 'Xem mục Tình trạng hệ thống.',
    category: 'Quản trị',
  },
  auditView: {
    label: 'Xem nhật ký',
    description: 'Xem ai đã làm gì, lúc nào.',
    category: 'Quản trị',
  },
  dataOverride: {
    label: 'Thao tác dữ liệu nâng cao',
    description: 'Xóa vĩnh viễn tờ khai, sửa hàng loạt tờ đã rà soát, sửa ngày vào tổ và ngày nghỉ, đối chiếu lại toàn bộ giấy phép.',
    category: 'Quản trị',
  },
  dataHealthManage: {
    label: 'Sao lưu và khôi phục dữ liệu',
    description: 'Chạy sao lưu, tải bản sao lưu, đổi lịch, khôi phục dữ liệu.',
    category: 'Quản trị',
  },
  accountManage: {
    label: 'Quản lý tài khoản và phân quyền',
    description: 'Tạo, khóa, đặt lại mật khẩu, phân quyền, đăng xuất máy từ xa. Người có quyền này tự cấp được mọi quyền khác.',
    category: 'Quản trị',
  },
  // spec ai-assistant L1: chỉ quản trị viên có sẵn; bật cho tài khoản nào thì tài khoản đó thấy nút trợ lý.
  aiUse: {
    label: 'Dùng trợ lý AI',
    description: 'Hỏi số liệu, nhờ trợ lý chuẩn bị việc và nhận bản tin sáng. Trợ lý chỉ làm được những việc người này vốn có quyền làm.',
    category: 'Quản trị',
  },
});
