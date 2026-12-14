// admin-area-upgrade B2 (design 6.2): nguon slip — cac phan tu cua
// kpi_adjustments.history_jsonb ({id, ts, actor, action, detail}).
// id muc log: 'slip:<adjustment id>:<history id>'. Thang hien thi suy ra
// tu month_start theo gio VN (month_start la nua dem VN = 17:00 UTC hom truoc).

import type { LogItem } from '../logMerge.js';
import {
  applyMemoryFilters,
  filterMemoryItemsByCursor,
  resolveActorName,
  sortMemoryItemsNewestFirst,
  type LogSource,
  type Queryable,
} from './index.js';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** yyyy-mm va mm/yyyy cua month_start theo gio Asia/Ho_Chi_Minh. */
export function vietnamMonthOf(monthStart: unknown): { yyyymm: string; mmyyyy: string } {
  const date = monthStart instanceof Date ? monthStart : new Date(String(monthStart));
  if (Number.isNaN(date.getTime())) {
    return { yyyymm: '', mmyyyy: '' };
  }
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  const year = vn.getUTCFullYear();
  const month = vn.getUTCMonth() + 1;
  const mm = String(month).padStart(2, '0');
  return { yyyymm: `${year}-${mm}`, mmyyyy: `${mm}/${year}` };
}

function summaryFor(action: string, staffName: string): string {
  switch (action) {
    case 'create':
      return `Tạo phiếu điểm cho ${staffName}`;
    case 'update':
      return `Sửa phiếu điểm của ${staffName}`;
    case 'delete':
      return `Xóa phiếu điểm của ${staffName}`;
    case 'status.approved':
      return `Duyệt phiếu điểm của ${staffName}`;
    case 'status.rejected':
      return `Từ chối phiếu điểm của ${staffName}`;
    case 'status.pending':
      return `Chuyển phiếu điểm của ${staffName} về chờ duyệt`;
    default:
      return `Thay đổi phiếu điểm của ${staffName}`;
  }
}

export type SlipLogItem = LogItem & { searchText?: string };

export function mapSlipElement(
  adjustmentId: string,
  monthStart: unknown,
  staffName: string,
  element: Record<string, unknown>,
  accountNames: ReadonlyMap<string, string>,
): SlipLogItem {
  const actor = text(element.actor) || null;
  const month = vietnamMonthOf(monthStart);
  return {
    id: `slip:${adjustmentId}:${text(element.id)}`,
    at: text(element.ts),
    actor,
    actorName: resolveActorName(actor, accountNames),
    area: 'adjustments',
    areaLabel: 'Điểm cộng trừ',
    summary: summaryFor(text(element.action), staffName),
    subject: month.mmyyyy
      ? { label: `Phiếu điểm tháng ${month.mmyyyy}`, href: `?tab=adjustments&month=${month.yyyymm}` }
      : null,
    searchText: JSON.stringify(element),
  };
}

export function createSlipSource(pool: Queryable): LogSource {
  return {
    id: 'slip',
    areas: ['adjustments'],
    async fetchPage({ before, limit, filters }) {
      const result = await pool.query(
        'SELECT id, month_start, staff_name_snapshot, history_jsonb FROM kpi_adjustments',
      );
      const accountNames = filters.accountNames ?? new Map<string, string>();
      const items: SlipLogItem[] = [];
      for (const row of result.rows) {
        const staffName = text(row.staff_name_snapshot);
        const adjustmentId = text(row.id);
        const history = Array.isArray(row.history_jsonb) ? row.history_jsonb : [];
        for (const element of history) {
          if (element && typeof element === 'object') {
            items.push(mapSlipElement(adjustmentId, row.month_start, staffName, element as Record<string, unknown>, accountNames));
          }
        }
      }
      const filtered = applyMemoryFilters(filterMemoryItemsByCursor(items, before), filters);
      return sortMemoryItemsNewestFirst(filtered).slice(0, Math.max(0, limit));
    },
  };
}
