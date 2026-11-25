import { API_V4_ROUTES } from './apiRoutes.js';
import { requestV4Json } from './v4WriteRequest.js';

// Lệnh ghi gán MST đi thẳng API miền (không qua shared-sync). Lỗi ném V4WriteError với câu tiếng Việt để hiện thẳng;
// module này không ghi cache.
export function createMstAssignmentsApi({ request = requestV4Json } = {}) {
  return {
    /** Lưu một lô thay đổi (bảng, từng dòng, sau import). Trả `{ created, updated, deleted, historyCount, rows }`. */
    saveMstChanges({ changes, source, detail } = {}) {
      return request('POST', API_V4_ROUTES.mstAssignments.batch, { changes, source, detail });
    },
    /** Đổi tên công ty của mọi dòng gán theo MST. Trả `{ updated, rows }`. */
    syncMstCompanyNames(items) {
      return request('POST', API_V4_ROUTES.mstAssignments.companySync, { items });
    },
  };
}