import { requestV4Json } from './v4WriteRequest.js';

export const IMPORT_COLUMNS_PATH = '/api/v4/ui-preferences/import-columns';

// Cấu hình cột tab Danh sách lưu theo từng tài khoản trên máy chủ (QĐ-07).
// `saveImportColumnsRemote` trả `{ layout, updatedAt }`; lỗi ném V4WriteError với câu tiếng Việt.
export function createUiPreferencesApi({ request = requestV4Json } = {}) {
  return {
    saveImportColumnsRemote({ hidden, widths } = {}) {
      return request('PUT', IMPORT_COLUMNS_PATH, { hidden, widths });
    },
  };
}
