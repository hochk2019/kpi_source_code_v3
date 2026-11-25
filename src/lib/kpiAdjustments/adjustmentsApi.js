import { requestV4Json } from '../v4WriteRequest.js';

export const KPI_ADJUSTMENTS_PATH = '/api/v4/kpi-adjustments';

const itemPath = (id) => `${KPI_ADJUSTMENTS_PATH}/${encodeURIComponent(id)}`;

// Lệnh ghi phiếu điểm KPI +/- đi thẳng API miền (không qua shared-sync).
// Mỗi hàm trả dữ liệu máy chủ; lỗi ném V4WriteError với câu tiếng Việt để hiện thẳng.
export function createKpiAdjustmentsApi({ request = requestV4Json } = {}) {
  return {
    create(payload) {
      return request('POST', KPI_ADJUSTMENTS_PATH, payload);
    },
    update(id, payload) {
      return request('PATCH', itemPath(id), payload);
    },
    changeStatus(id, { status, reason, expectedVersion } = {}) {
      return request('POST', `${itemPath(id)}/status`, { status, reason, expectedVersion });
    },
    remove(id, { expectedVersion } = {}) {
      const query = expectedVersion === undefined || expectedVersion === null ? '' : `?expectedVersion=${encodeURIComponent(expectedVersion)}`;
      return request('DELETE', `${itemPath(id)}${query}`, undefined);
    },
  };
}
