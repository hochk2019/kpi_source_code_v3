import { API_V4_ROUTES } from "@/lib/apiRoutes.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client đọc/ghi của tab Gán MST trên API miền /api/v4/mst-assignments (design 6.1). Lỗi ném
// V4WriteError với câu tiếng Việt để hiện thẳng; module này không ghi cache.
export function createMstPeriodsApi({ request = requestV4Json } = {}) {
  const query = (entries) => {
    const params = new URLSearchParams();
    for (const [key, value] of entries) {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    }
    const text = params.toString();
    return text ? `?${text}` : "";
  };

  return {
    /** Tổng quan một dòng mỗi MST kèm counts. */
    getOverview() {
      return request("GET", API_V4_ROUTES.mstAssignments.overview);
    },
    /** Chi tiết một MST: giai đoạn, khoảng trống, gợi ý, lịch sử. */
    getDetail(mst) {
      return request("GET", `${API_V4_ROUTES.mstAssignments.detail}${query([["mst", mst]])}`);
    },
    /** Lịch sử thay đổi của một MST (mặc định theo giới hạn máy chủ). */
    getHistory(mst, { limit } = {}) {
      return request("GET", `${API_V4_ROUTES.mstAssignments.history}${query([["mst", mst], ["limit", limit]])}`);
    },
    /** Người phụ trách của một MST tại một ngày theo chiều import/export. */
    resolveAssignment({ mst, date, direction } = {}) {
      return request(
        "GET",
        `${API_V4_ROUTES.mstAssignments.resolve}${query([["mst", mst], ["date", date], ["direction", direction]])}`,
      );
    },
    /** Quét MST có trong tờ khai mà chưa có trong danh sách; dryRun chỉ xem trước. */
    discover({ dryRun = false } = {}) {
      return request("POST", API_V4_ROUTES.mstAssignments.discover, { dryRun });
    },
    /** Xem trước áp dụng lại giai đoạn cho tờ khai: { msts, from?, to?, includeManual? }. */
    previewReapply({ msts, from, to, includeManual } = {}) {
      return request("POST", API_V4_ROUTES.mstAssignments.reapplyPreview, {
        msts,
        from,
        to,
        ...(includeManual ? { includeManual: true } : {}),
      });
    },
    /** Áp dụng lại cho tờ khai: thêm expectedWillChange khớp lượt xem trước. */
    applyReapply({ msts, from, to, expectedWillChange, expectedChangeFingerprint, includeManual } = {}) {
      return request("POST", API_V4_ROUTES.mstAssignments.reapply, {
        msts,
        from,
        to,
        expectedWillChange,
        ...(expectedChangeFingerprint ? { expectedChangeFingerprint } : {}),
        ...(includeManual ? { includeManual: true } : {}),
      });
    },
  };
}
