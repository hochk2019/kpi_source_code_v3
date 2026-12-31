/** Kiểu dữ liệu frontend của khu vực Tờ khai (design: Data Models → Frontend). */

export type ImportRowAction = 'insert' | 'update' | 'unchanged' | 'locked';

export interface PendingDeclaration {
  number: string;
  mst: string;
  branch: string;
  date: string;
  source: 'ecus' | 'file';
  reason: 'official' | 'channel' | 'verify';
  rowNumber: number;
  message: string;
  sourceId: string;
}

export interface ImportPreviewSummary {
  pending?: number;
  /** Số dòng nhận (file: rows.length; ECUS: số dòng lấy được). */
  received: number;
  toInsert: number;
  toUpdate: number;
  unchanged: number;
  reviewLocked: number;
  invalid: number;
  filteredByTaxCode: number;
  /** Số dòng có cảnh báo, vẫn được nhập (không cộng vào `received`). Job cũ không có trường này. */
  warnings?: number;
  /** R2.5: số dòng xem trước cuối cùng không có người phụ trách. */
  unassigned: number;
  /** R2.5: số MST mới chưa có trong danh sách gán. */
  newTaxCodes: number;
  /** Tờ đã rà soát sẽ được bổ sung trường còn trống (nằm trong toUpdate). Job cũ không có. */
  reviewedFilled?: number;
  /** Tờ đã xóa sẽ được khôi phục vì vẫn có trong nguồn (nằm trong toInsert; QĐ-03). Job cũ không có. */
  restored?: number;
}

export interface MstRegistrationSummary {
  added: number;
  failed: boolean;
}

/** R5.3: tổng kết đối chiếu giấy phép sau commit import (mirror ReconcileSummary của server). */
export interface LicenseReconcileSummary {
  checked: number;
  changed: number;
  stamped: number;
  skippedNoSource: number;
  skippedReviewed: number;
  skippedManual: number;
  skippedBeforeApplyFrom: number;
  alreadyCurrent: number;
  ruleStamp: string;
  ruleSetName: string;
  failed: string | null;
}

export interface ImportPreviewRow {
  key: string;
  so_tk: string;
  so_tk_full?: string;
  nhanh: string;
  date: string;
  mst: string;
  cong_ty?: string;
  agency?: string;
  payerState?: 'pending' | 'agency' | 'direct';
  loai_hinh?: string;
  num_items?: number;
  source_row_number?: number;
  status: 'new' | 'existing';
  locked: boolean;
  changedFields: string[];
  action: ImportRowAction;
}

export interface ImportPreviewIssue {
  rowNumber: number | null;
  code: 'missing_so_tk' | 'invalid_date' | 'invalid_row' | 'invalid_so_tk' | 'so_tk_normalized' | 'date_serial_converted' | 'deleted_branch_conflict';
  /** Thiếu = lỗi dòng (`error`); `warning` = dòng vẫn được nhập. */
  severity?: 'error' | 'warning';
  message: string;
}

export interface ImportPreview {
  pendingRows?: PendingDeclaration[];
  source: 'file' | 'ecus';
  summary: ImportPreviewSummary;
  rows: ImportPreviewRow[];
  /** Số dòng thực trả theo từng trạng thái (để chia đều xem trước). Job cũ không có trường này. */
  rowsByAction?: Record<ImportRowAction, number>;
  rowsTruncated: boolean;
  limited: boolean;
  issues: ImportPreviewIssue[];
  issuesTruncated: boolean;
  fetched: number;
  range: { from: string; to: string };
  previewHash: string;
}

export interface ImportCommitResult {
  /** Số dòng đã chuyển sang danh sách chờ, nằm trong skipped. */
  pending?: number;
  fetched: number;
  imported: number;
  updated: number;
  skipped: number;
  reviewLocked: number;
  runAt: string;
  actor: string;
  reason: string;
  jobId?: string;
  /** ecus-import-overhaul: commit dùng ảnh chụp của lần xem trước, không truy vấn lại ECUS. Job cũ không có trường này. */
  usedPreviewSnapshot?: boolean;
  /** ecus-import-overhaul: số tờ khai đã xóa mềm bị bỏ qua khi người dùng không chọn khôi phục. */
  deletedSkipped?: number;
  /** R3.5: kết quả đăng ký MST mới sau commit; job cũ có thể không có trường này. */
  mstRegistration?: MstRegistrationSummary;
  /** R5.3: kết quả đối chiếu giấy phép sau commit; job cũ có thể không có trường này. */
  licenseReconcile?: LicenseReconcileSummary | null;
  /** ecus-operator-attribution design 5.4: máy truyền ghi nhận sau commit lấy từ ECUS. */
  operators?: { fetched: number; stored: number; machinesAdded: number; failed: string; split?: { changed: number } } | null;
  /** spec unknown-type-codes R2.3: mã loại hình chưa có trong quy tắc KPI gặp trong lô; job cũ có thể không có trường này. */
  unknownTypeCodes?: Array<{ code: string; count: number }>;
  /** Có trong job đọc qua `GET /imports/jobs/:jobId`; danh sách chỉ có `updatesCount`. */
  updates?: ImportUpdateDetail[];
  updatesCount?: number;
  updatesTruncated?: boolean;
}

export type ImportUpdateReason = 'source_changed' | 'suffix_promoted' | 'filled_blank';

export interface ImportUpdateDetail {
  key: string;
  soTk: string;
  nhanh: string;
  reason: ImportUpdateReason;
  inBatch?: boolean;
  fields: Array<{ field: string; before: unknown; after: unknown }>;
}

export type ImportJobStatus = 'queued' | 'running' | 'completed' | 'failed';

/** Giai đoạn thật của job ECUS (design §1): dùng cho `ImportJob.detail.stage` và `ImportJob.error.stage`. */
export type ImportJobStage = 'querying' | 'planning' | 'writing' | 'finalizing';

/** Sự kiện MỚI NHẤT của job đang chạy; không có khi job đã kết thúc. */
export interface ImportJobDetail {
  stage: ImportJobStage;
  /** Chỉ ở stage 'writing'. */
  written?: number;
  total?: number;
  /** Chỉ ở stage 'planning'. */
  fetched?: number;
  fromSnapshot?: boolean;
}

export interface ImportJob {
  id: string;
  source: 'ecus' | 'file';
  status: ImportJobStatus;
  actor: string;
  reason: string;
  fileName: string | null;
  rowCount: number | null;
  from: string;
  to: string;
  includeTaxCodes: string[];
  excludeTaxCodes: string[];
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  step?: string;
  progress?: number;
  detail?: ImportJobDetail;
  result: ImportCommitResult | null;
  error: { message: string; code?: string; number?: number; stage?: ImportJobStage } | null;
}

export type MappedImportRow = Record<string, unknown> & {
  so_tk?: string;
  date?: string;
  source_row_number: number;
};

/* ───────── Cấu hình nguồn (bảng "Form cấu hình nguồn") ───────── */

export type EcusScheduleMode = 'minutes' | 'hours' | 'daily' | 'custom';

export interface EcusSchedulePreset {
  mode: EcusScheduleMode;
  value: number;
  time: string;
  cron: string;
}

export interface EcusConnectionConfig {
  server?: string;
  database?: string;
  user?: string;
  /** Server luôn trả chuỗi rỗng; dùng `hasPassword` để biết đã lưu mật khẩu. */
  password?: string;
  port?: number;
  requestTimeout?: number;
  hasPassword?: boolean;
  options: {
    encrypt: boolean;
    trustServerCertificate: boolean;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface EcusAutoSyncConfig {
  everyMinutes: number;
  workStart: string;
  workEnd: string;
  workDays: number[];
  nightlyTime: string;
  dayWindowDays: number;
  nightWindowDays: number;
  inventoryMonths: number;
  lateGraceDays: number;
  lateTrackingSince?: string;
  [key: string]: unknown;
}

/** Hồ sơ kết nối ECUS (xem design §3.2). */
export interface EcusConnectionProfileView {
  id: string;
  name: string;
  isActive: boolean;
  connection: EcusConnectionConfig;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface EcusProfilesList {
  profiles: EcusConnectionProfileView[];
  activeProfileId: string;
}

export interface EcusSyncConfig {
  enabled: boolean;
  schedule: string;
  schedulePreset: EcusSchedulePreset;
  rangeDays: number;
  preferMonthFirst: boolean;
  includeTaxCodes: string[];
  excludeTaxCodes: string[];
  connection: EcusConnectionConfig;
  activeProfile?: { id: string; name: string };
  profiles?: EcusConnectionProfileView[];
  auto?: EcusAutoSyncConfig;
  updatedAt?: string | null;
  updatedBy?: string | null;
  [key: string]: unknown;
}

/** Phản hồi `GET /imports/ecus-status`. */
export interface EcusStatus {
  backend: { ok: boolean; state: string; checkedAt: string };
  database: Record<string, unknown>;
  config: EcusSyncConfig;
}

export interface CoCodeConfig {
  version: number;
  whitelist: string[];
  blacklist: string[];
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface CoCodeCatalogEntry {
  code: string;
  lineCount: number;
  declarationCount: number;
}

export interface CoCodeCatalog {
  range: { from: string; to: string };
  codes: CoCodeCatalogEntry[];
  noCodeLineCount: number;
  totalLineCount: number;
  fetchedAt: string;
}

export interface DeclarationAlertConfig {
  enabled: boolean;
  thresholdDays: number;
  autoResolveReviewed: boolean;
  /** Chỉ đọc. */
  channel: string;
}
