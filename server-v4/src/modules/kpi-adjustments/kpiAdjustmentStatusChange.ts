import { randomUUID } from 'node:crypto';

import type { KpiAdjustmentStoredRecord } from './kpiAdjustmentsStore.js';

// Hàm thuần cho lịch sử và đổi trạng thái phiếu điểm KPI (không đọc/ghi store).

export type AdjustmentHistoryEntry = {
  id: string;
  ts: string;
  /** Giữ song song với `ts`: lịch sử cũ của máy chủ chỉ có `timestamp`. */
  timestamp: string;
  actor: string;
  action: string;
  detail: string;
  changes?: unknown;
};

export function createAdjustmentHistoryEntry(input: {
  action: string;
  actor: string;
  detail?: string;
  changes?: unknown;
  now?: string;
}): AdjustmentHistoryEntry {
  const now = input.now ?? new Date().toISOString();
  return {
    id: `adj-hist-${randomUUID()}`,
    ts: now,
    timestamp: now,
    actor: input.actor,
    action: input.action,
    detail: input.detail ? input.detail : '',
    ...(input.changes ? { changes: input.changes } : {}),
  };
}

/** Duyệt hoặc từ chối: lý do nằm trong lịch sử, `note` (ghi chú của người tạo) giữ nguyên. */
export function buildStatusChangeRecord(
  current: KpiAdjustmentStoredRecord,
  input: { status: 'approved' | 'rejected'; reason?: string; actor: string; now: string },
): KpiAdjustmentStoredRecord {
  const { status, actor, now } = input;
  const approved = status === 'approved';
  const history = Array.isArray(current.history) ? current.history.slice() : [];
  history.push(createAdjustmentHistoryEntry({ action: `status.${status}`, actor, detail: input.reason, now }));

  return {
    ...current,
    references: Array.isArray(current.references) ? current.references.slice() : [],
    status,
    approvedAt: approved ? now : undefined,
    approvedBy: approved ? actor : undefined,
    rejectedAt: approved ? undefined : now,
    rejectedBy: approved ? undefined : actor,
    history,
    version: (current.version ?? 1) + 1,
    updatedAt: now,
    updatedBy: actor,
  };
}

/** Lịch sử cũ của máy chủ chỉ có `timestamp`; giao diện đọc `ts`. Thêm `ts` khi trả về, không đổi dữ liệu đã lưu. */
export function withHistoryTs(history: unknown): unknown[] {
  if (!Array.isArray(history)) {
    return [];
  }
  return history.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return entry;
    }
    const item = entry as Record<string, unknown>;
    return item.ts ? item : { ...item, ts: item.timestamp ?? '' };
  });
}

export function buildDeleteHistoryEntry(actor: string, now: string): AdjustmentHistoryEntry {
  return createAdjustmentHistoryEntry({ action: 'delete', actor, now });
}