import { API_V4_ROUTES } from "@/lib/apiRoutes.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client của công cụ "Đối chiếu lại kỳ này" trên API miền /api/v4/declarations (design 6.2).
// Lỗi ném V4WriteError với status/code/message tiếng Việt để dialog hiện thẳng; module không ghi cache.
export function createLicenseReconcileApi({ request = requestV4Json } = {}) {
  const scopeBody = ({ from, to } = {}) => ({
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  });

  return {
    /** Xem trước đối chiếu giấy phép theo khoảng ngày của danh sách (trống = mọi ngày). */
    previewReconcile({ from, to, includeManual } = {}) {
      return request("POST", API_V4_ROUTES.declarations.reconcilePreview, {
        ...scopeBody({ from, to }),
        ...(includeManual ? { includeManual: true } : {}),
      });
    },
    /** Áp dụng đối chiếu: expectedWillChange khớp đúng lượt xem trước đang hiện. */
    applyReconcile({ from, to, expectedWillChange, includeManual } = {}) {
      return request("POST", API_V4_ROUTES.declarations.reconcile, {
        ...scopeBody({ from, to }),
        expectedWillChange,
        ...(includeManual ? { includeManual: true } : {}),
      });
    },
  };
}
