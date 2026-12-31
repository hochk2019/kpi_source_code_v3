import type { ImportWorkspaceAccess } from '../importWorkspaceAccess';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import type {
  ImportCommitResult,
  ImportJob,
  ImportJobStatus,
  ImportPreview,
  MappedImportRow,
} from '../importWorkspaceTypes';

/** Máy trạng thái wizard nhập liệu: kiểu, guard và hàm suy diễn thuần (design: Máy trạng thái wizard). */

export type ImportSourceKind = 'file' | 'ecus';

export type WizardStatus =
  | 'idle'
  | 'parsing'
  | 'sourceReady'
  | 'validating'
  | 'review'
  | 'confirm'
  | 'confirmDialog'
  | 'committing'
  | 'done'
  | 'failed';

export type ReviewFilter = 'all' | 'insert' | 'update' | 'unchanged' | 'locked';

export interface ImportUiError {
  stage: 'parse' | 'preview' | 'commit' | 'poll';
  status?: number;
  code: string;
  message: string;
  /** Bước server báo lỗi (`job.error.stage`); khác nghĩa với `stage` (nơi lỗi xảy ra trong wizard). */
  failedStage?: string;
}

export interface WizardFileState {
  fileName: string;
  fileSize: number;
  sheetName: string;
  sheetRows: Record<string, unknown>[];
  rows: MappedImportRow[];
}

export interface EcusParams {
  from: string;
  to: string;
  includeTaxCodes: string[];
}

export type EcusFieldErrors = Partial<Record<'from' | 'to' | 'includeTaxCodes', string>>;

export interface ImportWizardState {
  status: WizardStatus;
  source: ImportSourceKind | null;
  file: WizardFileState | null;
  ecus: EcusParams;
  ecusTouched: boolean;
  options: { autoAssignStaff: boolean; restoreDeleted: boolean; reason: string };
  preview: ImportPreview | null;
  revalidateTarget: 'review' | 'confirm';
  reviewFilter: ReviewFilter;
  requestId: number;
  job: null | {
    id: string;
    status: ImportJobStatus;
    step?: string;
    progress?: number;
    /** Sự kiện mới nhất từ server. */
    detail?: ImportJob['detail'];
    /** Bật khi đã từng thấy `detail.fromSnapshot === true`; giữ ở các lần cập nhật sau. */
    fromSnapshot?: boolean;
  };
  startedAt: number | null;
  runInBackground: boolean;
  result: ImportCommitResult | null;
  error: ImportUiError | null;
  fieldErrors: EcusFieldErrors;
}

export type ImportWizardEvent =
  | { type: 'SELECT_SOURCE'; source: ImportSourceKind; today?: string }
  | { type: 'FILE_PARSE_STARTED' }
  | {
      type: 'FILE_PARSED';
      requestId: number;
      workbook: Omit<WizardFileState, 'rows'>;
      rows: MappedImportRow[];
    }
  | { type: 'FILE_REJECTED'; requestId?: number; error: ImportUiError }
  | { type: 'CLEAR_FILE' }
  | { type: 'ECUS_DEFAULTS_LOADED'; includeTaxCodes: string[] }
  | { type: 'ECUS_PARAMS_CHANGED'; patch: Partial<EcusParams>; today: string }
  | { type: 'SUBMIT_SOURCE' }
  | { type: 'PREVIEW_SUCCEEDED'; requestId: number; preview: ImportPreview; rows?: MappedImportRow[] }
  | { type: 'PREVIEW_FAILED'; requestId: number; error: ImportUiError }
  | { type: 'CANCEL_PREVIEW' }
  | { type: 'SET_REVIEW_FILTER'; filter: ReviewFilter }
  | { type: 'GO_CONFIRM' }
  | { type: 'BACK' }
  | { type: 'OPTIONS_CHANGED'; options: Partial<ImportWizardState['options']> }
  | { type: 'OPEN_CONFIRM_DIALOG' }
  | { type: 'CLOSE_CONFIRM_DIALOG' }
  | { type: 'COMMIT_START'; now: number }
  | { type: 'COMMIT_JOB_CREATED'; requestId: number; job: NonNullable<ImportWizardState['job']> }
  | { type: 'JOB_UPDATED'; job: NonNullable<ImportWizardState['job']> }
  | { type: 'COMMIT_SUCCEEDED'; result: ImportCommitResult }
  | { type: 'COMMIT_FAILED'; error: ImportUiError }
  | { type: 'RUN_IN_BACKGROUND' }
  | { type: 'RETRY' }
  | { type: 'RESUME_JOB'; job: ImportJob; now: number }
  | { type: 'RESET'; now: number };

const DAY_MS = 86_400_000;
const MAX_ECUS_RANGE_DAYS = 31;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (n: number): string => String(n).padStart(2, '0');

/** `Date` → 'YYYY-MM-DD' theo giờ địa phương. */
export function toYmd(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Số ngày (UTC, không lệch DST) của chuỗi 'YYYY-MM-DD'; `null` nếu không hợp lệ. */
function ymdToDayNumber(ymd: string): number | null {
  const m = YMD_RE.exec(ymd);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return Math.round(ms / DAY_MS);
}

export function validateEcusParams(e: Pick<EcusParams, 'from' | 'to'>, today: string): EcusFieldErrors {
  const errors = IMPORT_COPY.errors;
  const out: EcusFieldErrors = {};
  const from = ymdToDayNumber(e.from);
  const to = ymdToDayNumber(e.to);
  if (from === null) out.from = errors.dateRequired;
  if (to === null) out.to = errors.dateRequired;
  if (from === null || to === null) return out;
  if (from > to) {
    out.to = errors.dateOrder;
    return out;
  }
  const todayNumber = ymdToDayNumber(today);
  if (todayNumber !== null && to > todayNumber) out.to = errors.dateFuture;
  if (to - from + 1 > MAX_ECUS_RANGE_DAYS) out.from = errors.dateRangeTooLong;
  return out;
}

export function createInitialWizardState(
  access: Pick<ImportWorkspaceAccess, 'canUploadFile' | 'canSyncEcus'>,
  now: Date = new Date(),
): ImportWizardState {
  const source: ImportSourceKind | null = access.canUploadFile ? 'file' : access.canSyncEcus ? 'ecus' : null;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfRange = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const ecus: EcusParams = { from: toYmd(startOfRange), to: toYmd(startOfToday), includeTaxCodes: [] };
  const state: ImportWizardState = {
    status: 'idle',
    source,
    file: null,
    ecus,
    ecusTouched: false,
    options: { autoAssignStaff: true, restoreDeleted: source === 'file', reason: '' },
    preview: null,
    revalidateTarget: 'review',
    reviewFilter: 'all',
    requestId: 0,
    job: null,
    startedAt: null,
    runInBackground: false,
    result: null,
    error: null,
    fieldErrors: {},
  };
  if (source === 'ecus' && Object.keys(validateEcusParams(ecus, ecus.to)).length === 0) {
    state.status = 'sourceReady';
  }
  return state;
}

export function stepOf(s: Pick<ImportWizardState, 'status' | 'revalidateTarget'>): 1 | 2 | 3 | 4 {
  switch (s.status) {
    case 'idle':
    case 'parsing':
    case 'sourceReady':
      return 1;
    case 'validating':
      return s.revalidateTarget === 'confirm' ? 3 : 1;
    case 'review':
      return 2;
    case 'confirm':
    case 'confirmDialog':
      return 3;
    default:
      return 4;
  }
}

export function hasWork(p: ImportPreview | null): boolean {
  return p !== null && p.summary.toInsert + p.summary.toUpdate + (p.summary.pending ?? 0) > 0;
}

/** `today` mặc định là hôm nay theo giờ địa phương; truyền vào khi cần xác định (test). */
export function isSourceReady(s: Pick<ImportWizardState, 'source' | 'file' | 'ecus'>, today: string = toYmd(new Date())): boolean {
  if (s.source === 'file') return s.file !== null && s.file.rows.length > 0;
  if (s.source === 'ecus') return Object.keys(validateEcusParams(s.ecus, today)).length === 0;
  return false;
}

export function isWizardBusy(s: Pick<ImportWizardState, 'status' | 'runInBackground'>): boolean {
  return s.status === 'parsing' || s.status === 'validating' || (s.status === 'committing' && !s.runInBackground);
}

export function canGoBack(s: Pick<ImportWizardState, 'status' | 'error'>): boolean {
  return s.status === 'review' || s.status === 'confirm' || (s.status === 'failed' && s.error?.code !== 'preview_stale');
}
