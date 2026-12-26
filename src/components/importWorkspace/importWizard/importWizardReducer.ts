import type { ImportWorkspaceAccess } from '../importWorkspaceAccess';
import {
  createInitialWizardState,
  hasWork,
  isSourceReady,
  toYmd,
  validateEcusParams,
  type ImportWizardEvent,
  type ImportWizardState,
  type WizardStatus,
} from './importWizardMachine';

/** Reducer thuần của wizard nhập liệu (design: Bảng chuyển trạng thái). Event không khớp → trả cùng tham chiếu state. */

type ReducerAccess = Pick<ImportWorkspaceAccess, 'canUploadFile' | 'canSyncEcus'>;

const isIn = (status: WizardStatus, list: WizardStatus[]): boolean => list.includes(status);

/** Tính lại `status` (idle/sourceReady) và `fieldErrors` theo nguồn hiện tại. `today` mặc định = `ecus.to` (bỏ qua kiểm tra ngày tương lai). */
function withReadiness(s: ImportWizardState, today: string = s.ecus.to): ImportWizardState {
  return {
    ...s,
    status: isSourceReady(s, today) ? 'sourceReady' : 'idle',
    fieldErrors: s.source === 'ecus' ? validateEcusParams(s.ecus, today) : {},
  };
}

const previewEndStatus = (s: ImportWizardState): WizardStatus =>
  s.revalidateTarget === 'confirm' ? 'confirm' : 'sourceReady';

export function importWizardReducer(
  state: ImportWizardState,
  event: ImportWizardEvent,
  access: ReducerAccess,
): ImportWizardState {
  switch (event.type) {
    case 'SELECT_SOURCE':
      if (!isIn(state.status, ['idle', 'sourceReady'])) return state;
      if (event.source === 'file' && !access.canUploadFile) return state;
      if (event.source === 'ecus' && !access.canSyncEcus) return state;
      return withReadiness({
        ...state, source: event.source, preview: null, error: null,
        options: { ...state.options, restoreDeleted: event.source === 'file' },
      }, event.today);

    case 'FILE_PARSE_STARTED':
      if (state.source !== 'file' || !isIn(state.status, ['idle', 'sourceReady'])) return state;
      return { ...state, status: 'parsing', requestId: state.requestId + 1, error: null };

    case 'FILE_PARSED':
      if (state.status !== 'parsing' || event.requestId !== state.requestId) return state;
      return {
        ...state,
        status: event.rows.length > 0 ? 'sourceReady' : 'idle',
        file: { ...event.workbook, rows: event.rows },
        preview: null,
      };

    case 'FILE_REJECTED':
      if (!isIn(state.status, ['parsing', 'idle', 'sourceReady'])) return state;
      if (event.requestId !== undefined && event.requestId !== state.requestId) return state;
      return { ...state, status: 'idle', file: null, preview: null, error: event.error };

    case 'CLEAR_FILE':
      if (!isIn(state.status, ['idle', 'sourceReady'])) return state;
      return { ...state, status: 'idle', file: null, error: null, preview: null };

    case 'ECUS_DEFAULTS_LOADED':
      if (state.ecusTouched) return state;
      return { ...state, ecus: { ...state.ecus, includeTaxCodes: event.includeTaxCodes } };

    case 'ECUS_PARAMS_CHANGED': {
      if (state.source !== 'ecus' || !isIn(state.status, ['idle', 'sourceReady'])) return state;
      const next: ImportWizardState = {
        ...state,
        ecus: { ...state.ecus, ...event.patch },
        ecusTouched: true,
        preview: null,
      };
      return withReadiness(next, event.today);
    }

    case 'SUBMIT_SOURCE':
      if (state.status !== 'sourceReady') return state;
      return { ...state, status: 'validating', revalidateTarget: 'review', requestId: state.requestId + 1, error: null };

    case 'PREVIEW_SUCCEEDED':
      if (state.status !== 'validating' || event.requestId !== state.requestId) return state;
      return {
        ...state,
        status: state.revalidateTarget,
        preview: event.preview,
        options: state.source === 'ecus' ? { ...state.options, restoreDeleted: false } : state.options,
        reviewFilter: 'all',
        file: event.rows && state.file ? { ...state.file, rows: event.rows } : state.file,
      };

    case 'PREVIEW_FAILED':
      if (state.status !== 'validating' || event.requestId !== state.requestId) return state;
      return { ...state, status: previewEndStatus(state), error: event.error };

    case 'CANCEL_PREVIEW':
      if (state.status !== 'validating') return state;
      return { ...state, status: previewEndStatus(state), requestId: state.requestId + 1, error: null };

    case 'SET_REVIEW_FILTER':
      if (state.status !== 'review') return state;
      return { ...state, reviewFilter: event.filter };

    case 'GO_CONFIRM':
      return state.status === 'review' && hasWork(state.preview) ? { ...state, status: 'confirm' } : state;

    case 'BACK':
      if (state.status === 'review') return { ...state, status: 'sourceReady', preview: null };
      if (state.status === 'confirm') return { ...state, status: 'review' };
      if (state.status === 'failed' && state.error?.code !== 'preview_stale') {
        // Không có preview (RESUME_JOB, lỗi stage 'parse') → về bước chọn nguồn, không sang confirm.
        if (state.preview === null || state.error?.stage === 'parse') {
          return withReadiness({ ...state, preview: null, error: null, job: null, runInBackground: false });
        }
        return { ...state, status: 'confirm', error: null };
      }
      return state;

    case 'OPTIONS_CHANGED': {
      if (state.status !== 'confirm') return state;
      const options = { ...state.options, ...event.options };
      if (state.source === 'file' && options.autoAssignStaff !== state.options.autoAssignStaff) {
        return { ...state, options, status: 'validating', revalidateTarget: 'confirm', requestId: state.requestId + 1 };
      }
      return { ...state, options };
    }

    case 'OPEN_CONFIRM_DIALOG':
      return state.status === 'confirm' && hasWork(state.preview) ? { ...state, status: 'confirmDialog' } : state;

    case 'CLOSE_CONFIRM_DIALOG':
      return state.status === 'confirmDialog' ? { ...state, status: 'confirm' } : state;

    case 'COMMIT_START':
      if (state.status !== 'confirmDialog' || !hasWork(state.preview)) return state;
      return startCommit(state, event.now);

    case 'COMMIT_JOB_CREATED':
      if (state.status !== 'committing' || state.source !== 'ecus' || event.requestId !== state.requestId) return state;
      return { ...state, job: event.job };

    case 'JOB_UPDATED':
      if (state.status !== 'committing' || !state.job || event.job.id !== state.job.id) return state;
      // `detail` chỉ là sự kiện mới nhất: cờ "dùng ảnh chụp" phải sống sót qua các lần cập nhật sau.
      if (state.job.fromSnapshot === true || event.job.detail?.fromSnapshot === true) {
        return { ...state, job: { ...event.job, fromSnapshot: true } };
      }
      return { ...state, job: event.job };

    case 'COMMIT_SUCCEEDED':
      return state.status === 'committing' ? { ...state, status: 'done', result: event.result } : state;

    case 'COMMIT_FAILED':
      return state.status === 'committing' ? { ...state, status: 'failed', error: event.error } : state;

    case 'RUN_IN_BACKGROUND':
      if (state.status !== 'committing' || state.source !== 'ecus' || state.job === null) return state;
      return { ...state, runInBackground: true };

    case 'RETRY':
      if (state.status !== 'failed') return state;
      if (state.error?.code === 'preview_stale') {
        return { ...state, status: 'validating', revalidateTarget: 'review', requestId: state.requestId + 1, error: null };
      }
      if (state.error?.stage === 'poll' && state.job !== null) {
        return { ...state, status: 'committing', error: null };
      }
      // Gửi lại commit: giữ `startedAt` cũ vì event RETRY không mang `now`.
      return startCommit(state, state.startedAt);

    case 'RESUME_JOB': {
      if (!isIn(state.status, ['idle', 'sourceReady']) || !access.canSyncEcus) return state;
      const parsed = event.job.startedAt ? Date.parse(event.job.startedAt) : NaN;
      return {
        ...state,
        status: 'committing',
        source: 'ecus',
        job: { id: event.job.id, status: 'running' },
        startedAt: Number.isFinite(parsed) ? parsed : event.now,
        runInBackground: true,
        result: null,
        error: null,
      };
    }

    case 'RESET': {
      if (isIn(state.status, ['committing', 'parsing', 'validating'])) return state;
      const now = new Date(event.now);
      const fresh = createInitialWizardState(access, now);
      return withReadiness({
        ...fresh, source: state.source, options: { ...fresh.options, restoreDeleted: state.source === 'file' },
      }, toYmd(now));
    }

    default:
      return state;
  }
}

function startCommit(state: ImportWizardState, startedAt: number | null): ImportWizardState {
  return {
    ...state,
    status: 'committing',
    startedAt,
    requestId: state.requestId + 1,
    job: null,
    result: null,
    error: null,
    runInBackground: false,
  };
}
