export const ACTIVE_IMPORT_JOB_KEY = 'importWorkspace.activeJob.v1';

export interface ActiveImportJob {
  jobId: string;
  source: 'ecus';
  startedAt: number;
  rowCount: number;
}

function getStorage(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function saveActiveImportJob(job: ActiveImportJob): void {
  try {
    getStorage()?.setItem(ACTIVE_IMPORT_JOB_KEY, JSON.stringify(job));
  } catch {
    // sessionStorage không khả dụng (chế độ riêng tư / hết dung lượng)
  }
}

function isActiveImportJob(value: unknown): value is ActiveImportJob {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.jobId === 'string' &&
    v.jobId.length > 0 &&
    v.source === 'ecus' &&
    typeof v.startedAt === 'number' &&
    typeof v.rowCount === 'number'
  );
}

export function clearActiveImportJob(): void {
  try {
    getStorage()?.removeItem(ACTIVE_IMPORT_JOB_KEY);
  } catch {
    // bỏ qua
  }
}

export function readActiveImportJob(): ActiveImportJob | null {
  try {
    const storage = getStorage();
    if (!storage) return null;
    const raw = storage.getItem(ACTIVE_IMPORT_JOB_KEY);
    if (raw === null) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    if (!isActiveImportJob(parsed)) {
      clearActiveImportJob();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
