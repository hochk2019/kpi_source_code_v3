import { API_V4_ROUTES } from "@/lib/apiRoutes.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client đọc/ghi của trang Tổ đội trên API miền /api/v4/teams (design 6.9). Lỗi ném V4WriteError
// với câu tiếng Việt của máy chủ để hiện thẳng trong hộp thoại; module này không ghi cache.
export function createTeamRosterApi({ request = requestV4Json } = {}) {
  return {
    /** Tổng quan trang Tổ đội: document roster, revision, MST đang giữ, mục cần xử lý. */
    getOverview() {
      return request("GET", API_V4_ROUTES.teams.overview);
    },
    /** Lịch sử thay đổi, mới nhất trước; `before` để xem trang tiếp (50 dòng một trang). */
    getHistory({ before } = {}) {
      const query = before !== undefined && before !== null && before !== "" ? `?before=${encodeURIComponent(String(before))}` : "";
      return request("GET", `${API_V4_ROUTES.teams.history}${query}`);
    },
    /** Xem trước chuyển tổ: { memberId, toTeamId, from } → số tờ khai sẽ đổi, số đã rà soát bị giữ. */
    previewMove(body) {
      return request("POST", API_V4_ROUTES.teams.movePreview, body);
    },
    /** Xem trước sửa ngày chuyển tổ/đi làm lại: { memberId, from, newFrom } → số tờ khai và khoảng đổi tổ. */
    previewDateChange(body) {
      return request("POST", "/api/v4/teams/date-change-preview", body);
    },
    /** Chạy một lệnh roster với revision đang đọc; 409 roster_stale khi dữ liệu đã đổi. */
    runCommand(expectedRevision, command) {
      return request("POST", API_V4_ROUTES.teams.commands, { expectedRevision, command });
    },
  };
}
