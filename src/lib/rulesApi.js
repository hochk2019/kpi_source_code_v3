import { API_V4_ROUTES } from './apiRoutes.js';
import { requestV4Json } from './v4WriteRequest.js';

function approvalFields(options) {
  return options.confirmLicenseHistory === true && options.historyToken
    ? { confirmLicenseHistory: true, historyToken: options.historyToken } : {};
}

const setPath = (ruleId) => `${API_V4_ROUTES.rules.sets}/${encodeURIComponent(ruleId)}`;

// Lệnh ghi bộ quy tắc KPI đi thẳng API miền (không qua shared-sync). Mỗi hàm trả `{ collection, ruleSet? }`
// của máy chủ; lỗi ném V4WriteError với câu tiếng Việt để hiện thẳng.
export function createRulesApi({ request = requestV4Json } = {}) {
  return {
    createRuleSet({ ruleSet, setAsDefault } = {}) {
      return request('POST', API_V4_ROUTES.rules.sets, { ruleSet, setAsDefault });
    },
    saveRuleSet(ruleId, { ruleSet, expectedVersion, setAsDefault, action, restoredFromVersion, effectiveFrom, ...options } = {}) {
      return request('PUT', setPath(ruleId), { ruleSet, expectedVersion, setAsDefault, action, restoredFromVersion, effectiveFrom, ...approvalFields(options) });
    },
    deleteRuleSet(ruleId, { expectedVersion } = {}) {
      const query = expectedVersion === undefined || expectedVersion === null ? '' : `?expectedVersion=${encodeURIComponent(expectedVersion)}`;
      return request('DELETE', `${setPath(ruleId)}${query}`, undefined);
    },
    activateRuleSet(ruleId, { effectiveFrom, expectedVersion, ...options } = {}) {
      const body = approvalFields(options);
      if (effectiveFrom !== undefined) body.effectiveFrom = effectiveFrom;
      if (expectedVersion !== undefined) body.expectedVersion = expectedVersion;
      return request('POST', API_V4_ROUTES.rules.activate(ruleId), body);
    },
    restoreRuleCollection(collection, { effectiveFrom, ...options } = {}) {
      return request('POST', API_V4_ROUTES.rules.collectionRestore, { collection, effectiveFrom, ...approvalFields(options) });
    },
    // Chỉ đọc: máy chủ tính phần đối chiếu giấy phép nếu lưu bản nháp này (design 7.4, route của B4).
    previewReconcile(ruleId, ruleSet) {
      return request('POST', `${setPath(ruleId)}/reconcile-preview`, { ruleSet });
    },
  };
}
