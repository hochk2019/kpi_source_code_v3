import { API_V4_ROUTES } from "@/lib/apiRoutes.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client đọc/ghi của trang Điểm cộng trừ trên API miền /api/v4/kpi-adjustments (design 5, bảng file).
// Lỗi ném V4WriteError với câu tiếng Việt của máy chủ để hiện thẳng trong panel/hộp thoại.
export function createPointSlipsApi({ request = requestV4Json } = {}) {
  const routes = API_V4_ROUTES.kpiAdjustments;
  return {
    /** Toàn bộ dữ liệu trang theo tháng: items, monthCounts, viewer, autoApprove, people, teams, types. */
    getPage(month) {
      const query = month ? `?month=${encodeURIComponent(month)}` : "";
      return request("GET", `${routes.page}${query}`);
    },
    /** Hộp thư: phiếu chờ duyệt (người duyệt) hoặc phiếu của mình bị từ chối / chờ duyệt (nhân viên). */
    getInbox() {
      return request("GET", routes.inbox);
    },
    /** Tra tờ khai theo số/MST/tên công ty, tối thiểu 3 ký tự. */
    lookupDeclarations(q) {
      return request("GET", `${routes.declarationLookup}?q=${encodeURIComponent(q)}`);
    },
    /** Tạo phiếu từ intent của form; máy chủ quyết trạng thái và điểm. */
    create(intent) {
      return request("POST", routes.base, intent);
    },
    /** Sửa phiếu; expectedVersion trong body để máy chủ bắt xung đột 409. */
    update(id, intent, expectedVersion) {
      return request("PATCH", routes.one(id), { ...intent, expectedVersion });
    },
    /** Duyệt hoặc từ chối (kèm lý do khi từ chối). */
    changeStatus(id, { status, reason, expectedVersion } = {}) {
      return request("POST", routes.status(id), { status, reason, expectedVersion });
    },
    /** Xoá mềm phiếu; expectedVersion đi qua query vì DELETE không có body. */
    remove(id, expectedVersion) {
      const query = expectedVersion !== undefined && expectedVersion !== null ? `?expectedVersion=${encodeURIComponent(String(expectedVersion))}` : "";
      return request("DELETE", `${routes.one(id)}${query}`);
    },
    /** Chấm điểm cả tổ một lượt: { month, entries }. */
    saveGrades(body) {
      return request("POST", routes.grades, body);
    },
    /** Xem trước nhập Excel: rows theo hợp đồng 4.6. */
    previewImport(rows) {
      return request("POST", routes.importPreview, { rows });
    },
    /** Nhập thật các dòng hợp lệ. */
    commitImport(rows) {
      return request("POST", routes.importCommit, { rows });
    },
    /** Lưu cài đặt: mức điểm từng loại phiếu, duyệt tự động. */
    saveSettings(patch) {
      return request("PUT", routes.settings, patch);
    },
    /** Đọc danh mục loại phiếu hiện hành + số lần dùng và quyền. */
    getCatalog() {
      return request("GET", "/api/v4/kpi-adjustments/catalog");
    },
    /** Lưu danh mục loại phiếu tạo phiên bản mới. */
    saveCatalog(body) {
      return request("PUT", "/api/v4/kpi-adjustments/catalog", body);
    },
    /** Danh sách các phiên bản danh mục, mới nhất trước. */
    getCatalogVersions() {
      return request("GET", "/api/v4/kpi-adjustments/catalog/versions");
    },
    /** Chi tiết thay đổi của một phiên bản danh mục. */
    getCatalogVersion(version) {
      return request("GET", `/api/v4/kpi-adjustments/catalog/versions/${encodeURIComponent(String(version))}`);
    },
    /** Khôi phục một phiên bản danh mục cũ thành phiên bản mới. */
    restoreCatalogVersion(version, body) {
      return request("POST", `/api/v4/kpi-adjustments/catalog/versions/${encodeURIComponent(String(version))}/restore`, body);
    },
  };
}
