// admin-area-upgrade D5 (design 10.6, 8.3): logic thuan tinh trang thai headline sao luu
// (ok / never / stale / off) va doc thoi diem tu id file `kpi-yyyymmdd-hhmmss-...`.
// Tach khoi file component de khong kich hoat warning react-refresh.

const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_MS = 48 * 60 * 60 * 1000;

export function backupTimestampFromId(id) {
  const match = /^kpi-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})(?:\d{3})?-/.exec(String(id || ''));
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function resolveBackupHeadline(data, now = Date.now()) {
  const items = Array.isArray(data?.items) ? data.items : [];
  if (data?.settings?.enabled === false) {
    return { status: 'off', latest: null, days: 0, nextRunAt: null, lastError: null };
  }
  const latest = items.find((item) => item?.createdAt && item?.rows !== null) ?? items.find((item) => item?.createdAt) ?? null;
  if (!latest) {
    return { status: 'never', latest: null, days: 0, nextRunAt: data?.nextRunAt ?? null, lastError: null };
  }
  const createdMs = Date.parse(latest.createdAt);
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const elapsed = Number.isFinite(createdMs) ? nowMs - createdMs : 0;
  if (elapsed >= STALE_MS) {
    const days = Math.max(1, Math.floor(elapsed / DAY_MS));
    const lastError = typeof data?.lastError === 'string' && data.lastError.trim() ? data.lastError.trim() : null;
    return { status: 'stale', latest, days, nextRunAt: data?.nextRunAt ?? null, lastError };
  }
  return { status: 'ok', latest, days: 0, nextRunAt: data?.nextRunAt ?? null, lastError: null };
}
