import { API_V4_ROUTES } from "@/lib/apiRoutes.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

// Client của công cụ "Đối chiếu lại kỳ này" trên API miền /api/v4/declarations (design 6.2).
// Lỗi ném V4WriteError với status/code/message tiếng Việt để dialog hiện thẳng; module không ghi cache.
export function createLicenseReconcileApi({ request = requestV4Json } = {}) {
  // Khi có keys (chọn tay trong danh sách mới, design 7.6) body chỉ mang keys — server
  // từ chối gửi đồng thời keys và khoảng ngày.
  const scopeBody = ({ from, to, keys } = {}) => {
    if (Array.isArray(keys) && keys.length) return { keys };
    return {
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    };
  };

  return {
    /** Xem trước đối chiếu giấy phép theo khoảng ngày của danh sách (trống = mọi ngày). */
    previewReconcile({ from, to, keys, includeManual } = {}) {
      return request("POST", API_V4_ROUTES.declarations.reconcilePreview, {
        ...scopeBody({ from, to, keys }),
        ...(includeManual ? { includeManual: true } : {}),
      });
    },
    /** Áp dụng đối chiếu: expectedWillChange khớp đúng lượt xem trước đang hiện. */
    applyReconcile({ from, to, keys, expectedWillChange, includeManual, previewToken } = {}) {
      return request("POST", API_V4_ROUTES.declarations.reconcile, {
        ...scopeBody({ from, to, keys }),
        expectedWillChange,
        ...(previewToken ? { previewToken } : {}),
        ...(includeManual ? { includeManual: true } : {}),
      });
    },
  };
}
