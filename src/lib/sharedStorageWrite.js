import { requestV4Json } from './v4WriteRequest.js';

const SHARED_SYNC_STORAGE_PATH = '/api/v4/shared-sync/storage';

/**
 * Ghi một khóa shared-sync mà KHÔNG ghi cache trước (khác `setItem` của storageClient): trả `{ value, meta }` của máy
 * chủ để nơi gọi tự ghi cache sau khi máy chủ xác nhận. Lỗi ném `V4WriteError` với câu tiếng Việt.
 * Chỉ dùng cho `team_roster_v1` (lưu Tổ đội); đặt ở module riêng để storageClient.js không phụ thuộc lớp gọi API miền.
 */
export async function putSharedStorageItem(key, value) {
  const payload = value === null || value === undefined ? { value: null } : { value };
  const response = await requestV4Json('PUT', `${SHARED_SYNC_STORAGE_PATH}/${encodeURIComponent(key)}`, payload);
  return { value: response?.value, meta: response?.meta ?? {} };
}