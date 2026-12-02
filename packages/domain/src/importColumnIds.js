// Mã cột của tab Danh sách (Nhập liệu tờ khai), dùng chung cho client và máy chủ.
// Không đổi giá trị hoặc thứ tự: cấu hình cột đã lưu của người dùng tham chiếu các mã này.

export const IMPORT_COLUMN_IDS = Object.freeze([
  'date',
  'declaration',
  'mst',
  'company',
  'type',
  'co',
  'items',
  'staff',
  'team',
  'agency',
  'status',
  'licenses',
  'reconcile',
  'kpi',
]);

export const IMPORT_AUX_COLUMN_IDS = Object.freeze(['history', 'update']);

// Chỉ admin được đổi hiển thị các cột này; người khác luôn thấy chúng bị ẩn.
export const IMPORT_SENSITIVE_COLUMNS = Object.freeze(['status', 'history', 'update']);

export const IMPORT_CONFIG_COLUMN_IDS = Object.freeze([
  ...IMPORT_COLUMN_IDS,
  ...IMPORT_AUX_COLUMN_IDS,
]);

export const DEFAULT_HIDDEN_IMPORT_COLUMN_IDS = Object.freeze([
  ...new Set([...IMPORT_AUX_COLUMN_IDS, 'status']),
]);

export const DEFAULT_IMPORT_COLUMN_VERSION = 2;

export const MIN_IMPORT_COLUMN_WIDTH = 80;
