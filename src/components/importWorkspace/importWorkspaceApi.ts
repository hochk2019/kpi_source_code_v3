import { fetchWithAuth } from '@/auth/localAuth';
import { toFileImportRow } from '@/components/dataImporter/dataImporterFileCommit';
import { toImportApiError } from './importApiErrors';
import type {
  CoCodeConfig,
  CoDiscrepancyConfig,
  CoDiscrepancyPayload,
  DeclarationAlertConfig,
  EcusStatus,
  EcusSyncConfig,
  ImportCommitResult,
  ImportJob,
  ImportJobStatus,
  ImportPreview,
  MappedImportRow,
} from './importWorkspaceTypes';

const BASE = '/api/v4/declarations/imports';

export type FileImportRow = Record<string, unknown> & { so_tk: string; source_row_number: number };

export interface EcusPreviewBody {
  from: string;
  to: string;
  includeTaxCodes?: string[];
  excludeTaxCodes?: string[];
  rowsLimit?: number;
  requestTimeout?: number;
}

export interface EcusCommitBody {
  from: string;
  to: string;
  includeTaxCodes?: string[];
  excludeTaxCodes?: string[];
  requestTimeout?: number;
  previewHash: string;
  fetchedTotal?: number;
  reason?: string;
  async?: boolean;
}

export interface FilePreviewBody {
  rows: FileImportRow[];
  fileName: string;
  rowsLimit: number;
  autoAssignStaff?: boolean;
}

export interface FileCommitBody {
  rows: FileImportRow[];
  fileName: string;
  reason?: string;
  previewHash: string;
  autoAssignStaff?: boolean;
}

export interface ImportJobsQuery {
  source: 'all' | 'ecus' | 'file';
  /** `running` ở UI được gửi lên server thành `active` (queued + running). */
  status: 'all' | ImportJobStatus | 'active';
  limit: number;
}

export interface ImportWorkspaceApi {
  previewFile(body: FilePreviewBody, signal?: AbortSignal): Promise<ImportPreview>;
  commitFile(body: FileCommitBody, signal?: AbortSignal): Promise<ImportCommitResult>;
  previewEcus(body: EcusPreviewBody, signal?: AbortSignal): Promise<ImportPreview>;
  commitEcus(body: EcusCommitBody, signal?: AbortSignal): Promise<ImportJob>;
  readJob(jobId: string, signal?: AbortSignal): Promise<ImportJob>;
  /** Chi tiết job (kể cả `result.updates`) cho mọi nguồn, theo phạm vi quyền lịch sử. */
  readImportJob(jobId: string, signal?: AbortSignal): Promise<ImportJob>;
  listJobs(query: ImportJobsQuery, signal?: AbortSignal): Promise<{ jobs: ImportJob[]; scope: 'all' | 'own' }>;
  readEcusConfig(): Promise<EcusSyncConfig>;
  saveEcusConfig(config: Partial<EcusSyncConfig>, preservePassword: boolean): Promise<EcusSyncConfig>;
  readEcusStatus(): Promise<EcusStatus>;
  readCoCodes(): Promise<CoCodeConfig>;
  saveCoCodes(config: Pick<CoCodeConfig, 'whitelist' | 'blacklist'>): Promise<CoCodeConfig>;
  readCoDiscrepancy(): Promise<CoDiscrepancyPayload>;
  saveCoDiscrepancyConfig(config: CoDiscrepancyConfig): Promise<CoDiscrepancyConfig>;
  runCoDiscrepancy(range?: { from: string; to: string }): Promise<Record<string, unknown>>;
  readAlertConfig(): Promise<DeclarationAlertConfig>;
  saveAlertConfig(config: DeclarationAlertConfig): Promise<{ config: DeclarationAlertConfig }>;
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/** Hàng đã `mapRow` → payload gửi server (giữ `source_row_number` để báo lỗi theo dòng Excel). */
export function toFileImportPayloadRow(row: MappedImportRow): FileImportRow {
  return { ...toFileImportRow(row), source_row_number: row.source_row_number };
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- payload server chua co schema chat; caller ep kieu.
type AnyRecord = Record<string, any>;

export function createImportWorkspaceApi(fetchFn: FetchFn = fetchWithAuth as FetchFn): ImportWorkspaceApi {
  async function request<T = AnyRecord>(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const init: RequestInit = {
      method,
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal,
    };
    if (method === 'GET') init.cache = 'no-store';
    if (body !== undefined) init.body = JSON.stringify(body);

    let response: Response;
    try {
      response = await fetchFn(`${BASE}${path}`, init);
    } catch (cause) {
      if (isAbort(cause)) throw cause;
      throw await toImportApiError(null, cause);
    }
    if (!response.ok) throw await toImportApiError(response);
    try {
      return (await response.json()) as T;
    } catch {
      return {} as T;
    }
  }

  const get = <T = AnyRecord>(path: string, signal?: AbortSignal) => request<T>('GET', path, undefined, signal);
  const post = <T = AnyRecord>(path: string, body: unknown, signal?: AbortSignal) => request<T>('POST', path, body, signal);
  const put = <T = AnyRecord>(path: string, body: unknown) => request<T>('PUT', path, body);

  return {
    async previewFile(body, signal) {
      return (await post('/file-preview', body, signal)).preview;
    },
    async commitFile(body, signal) {
      return (await post('/file-commit', body, signal)).result;
    },
    async previewEcus(body, signal) {
      return (await post('/ecus-preview', body, signal)).preview;
    },
    async commitEcus(body, signal) {
      return (await post('/ecus-commit', body, signal)).job;
    },
    async readJob(jobId, signal) {
      return (await get(`/ecus-jobs/${encodeURIComponent(jobId)}`, signal)).job;
    },
    async readImportJob(jobId, signal) {
      return (await get(`/jobs/${encodeURIComponent(jobId)}`, signal)).job;
    },
    async listJobs(query, signal) {
      const params = new URLSearchParams();
      if (query.source !== 'all') params.set('source', query.source);
      const status = (query.status as string) === 'running' ? 'active' : query.status;
      if (status !== 'all') params.set('status', status);
      params.set('limit', String(query.limit));
      const data = await get(`/jobs?${params.toString()}`, signal);
      return { jobs: Array.isArray(data.jobs) ? data.jobs : [], scope: data.scope === 'own' ? 'own' : 'all' };
    },
    async readEcusConfig() {
      return (await get('/ecus-config')).config;
    },
    async saveEcusConfig(config, preservePassword) {
      const next = { ...config, connection: config.connection ? { ...config.connection } : undefined };
      if (next.connection && next.connection.password === '') delete next.connection.password;
      if (!next.connection) delete next.connection;
      return (await put('/ecus-config', { config: next, preservePassword })).config;
    },
    async readEcusStatus() {
      const { ok: _ok, ...status } = await get('/ecus-status');
      return status as EcusStatus;
    },
    async readCoCodes() {
      return (await get('/co-codes')).config;
    },
    async saveCoCodes(config) {
      return (await put('/co-codes', { config })).config;
    },
    async readCoDiscrepancy() {
      const data = await get('/co-discrepancy');
      return { config: data.config, state: data.state };
    },
    async saveCoDiscrepancyConfig(config) {
      return (await put('/co-discrepancy/config', { config })).config;
    },
    async runCoDiscrepancy(range) {
      return (await post('/co-discrepancy/run', range ? { range } : {})).result;
    },
    async readAlertConfig() {
      return (await get('/alerts/config')).config;
    },
    async saveAlertConfig(config) {
      const data = await put('/alerts/config', { config });
      return { config: data.config };
    },
  };
}
