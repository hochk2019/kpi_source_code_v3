// ─── ECUS Sync Redesign — Shared Types ───────────────────────────────────────
// Source: .kiro/specs/ecus-sync-redesign/design.md
// Requirements: 3.1, 4.1–4.5, 5.6, 8.1

// ─── Error Classification ────────────────────────────────────────────────────

export type ErrorCategory =
  | 'connection_timeout'
  | 'query_timeout'
  | 'auth_failure'
  | 'network_unreachable'
  | 'unknown';

export type ErrorSeverity = 'warning' | 'error' | 'info';

export interface ClassifiedError {
  category: ErrorCategory;
  severity: ErrorSeverity;
  message: string;
  rawCode?: string;
  rawMessage?: string;
}

// ─── Connection Status ───────────────────────────────────────────────────────

export type ConnectionStatus = {
  state: 'connected' | 'healthy' | 'error' | 'disconnected' | 'unknown';
  serverName?: string;
  databaseName?: string;
  errorField?: string;
};

// ─── Job Status (Backend → Frontend) ─────────────────────────────────────────

export interface EcusJobStatusResponse {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  actor: string;
  reason: string;
  from: string;
  to: string;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  step?: string;
  progress?: number;
  result: {
    imported: number;
    skipped: number;
    errors: number;
  } | null;
  error: {
    message: string;
    code?: string;
    number?: number;
  } | null;
}

// ─── Sync Activity Log ───────────────────────────────────────────────────────

export interface SyncActivityLogEntry {
  timestamp: string;
  operation: 'preview' | 'commit';
  outcome: 'success' | 'error' | 'cancelled';
  rowCount: number;
  durationMs: number;
  jobId?: string;
  errorMessage?: string;
}

// ─── Preview Data ────────────────────────────────────────────────────────────

export interface PreviewRow {
  so_tk: string;
  ngay_dang_ky: string;
  loai_hinh: string;
  mst: string;
  cong_ty: string;
  muc_hang: number;
  license_count: number;
  license_codes: string;
  co_count_num: number;
}

export interface EcusPreviewResult {
  rows: PreviewRow[];
  limited: boolean;
  fetched: number;
  range: { from: string; to: string };
}
