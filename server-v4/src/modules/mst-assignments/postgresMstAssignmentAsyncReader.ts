import type { Pool } from 'pg';

import type { MstAssignmentAsyncReader } from './mstAssignmentAsyncReader.js';
import type { BusinessSnapshotSourceKind } from '../../persistence/businessSnapshotReader.js';
import { MST_ROW_PROJECTION_SQL } from './postgresMstAssignmentsStore.js';

type PoolLike = Pick<Pool, 'query'>;

type MstAssignmentRow = {
  mst?: unknown;
  company?: unknown;
  person_import?: unknown;
  person_export?: unknown;
  team?: unknown;
  effective_from?: unknown;
  effective_to?: unknown;
  status?: unknown;
};

// Cùng phép chiếu với đường ghi (postgresMstAssignmentsStore): tên theo khóa ngoại tới Tổ đội, không còn thì theo tên
// đã lưu; PostgreSQL lưu khoảng ngày dạng [từ, đến+1) nên ngày kết thúc đọc ra là `upper - 1`.
const READ_MST_ASSIGNMENTS_SQL =
  `${MST_ROW_PROJECTION_SQL} ` +
  'ORDER BY ma.tax_code ASC, lower(ma.valid_during) ASC NULLS FIRST, upper(ma.valid_during) ASC NULLS LAST';

const READ_MST_HISTORY_SQL =
  'SELECT id, tax_code, event_type, payload, actor_username, occurred_at ' +
  'FROM mst_assignment_events ORDER BY occurred_at DESC, id DESC LIMIT $1';

// Lịch sử của một MST lọc ngay trong SQL (design 4.3): tránh đọc 500 sự kiện mới nhất của cả bảng rồi lọc trong bộ nhớ.
const READ_MST_HISTORY_FOR_TAX_CODE_SQL =
  'SELECT id, tax_code, event_type, payload, actor_username, occurred_at ' +
  'FROM mst_assignment_events WHERE tax_code = $1 ORDER BY occurred_at DESC, id DESC LIMIT $2';

type MstEventRow = {
  id?: unknown;
  tax_code?: unknown;
  event_type?: unknown;
  payload?: unknown;
  actor_username?: unknown;
  occurred_at?: unknown;
};

export class PostgresMstAssignmentAsyncReader implements MstAssignmentAsyncReader {
  private readonly sourceKind: Extract<BusinessSnapshotSourceKind, 'dual-write' | 'relational-store'>;

  constructor(
    private readonly fallbackReader: MstAssignmentAsyncReader,
    private readonly pool: PoolLike,
    options: {
      sourceKind?: Extract<BusinessSnapshotSourceKind, 'dual-write' | 'relational-store'>;
    } = {},
  ) {
    this.sourceKind = options.sourceKind ?? 'dual-write';
  }

  getSourceKind() {
    return this.sourceKind;
  }

  getHotPathKeys() {
    return this.fallbackReader.getHotPathKeys();
  }

  getLegacyDbFile(): string | null {
    return this.fallbackReader.getLegacyDbFile();
  }

  async readMstAssignmentRows(): Promise<unknown[]> {
    try {
      const result = await this.pool.query<MstAssignmentRow>(READ_MST_ASSIGNMENTS_SQL);
      if (Array.isArray(result.rows) && result.rows.length > 0) {
        return result.rows.map((row) => ({
          mst: normalizeText(row.mst),
          company: normalizeText(row.company),
          person_import: normalizeText(row.person_import),
          person_export: normalizeText(row.person_export),
          team: normalizeText(row.team),
          effective_from: normalizeText(row.effective_from),
          effective_to: normalizeText(row.effective_to),
          status: normalizeText(row.status),
        }));
      }
    } catch (error) {
      // Fall back to the SQLite compatibility reader while Postgres backfill is incomplete.
      console.error('[mst-assignments] relational read failed', error instanceof Error ? error.message : error);
    }

    return this.fallbackReader.readMstAssignmentRows();
  }

  async readHistoryEntries(limit = 500): Promise<unknown[]> {
    try {
      const result = await this.pool.query<MstEventRow>(READ_MST_HISTORY_SQL, [limit]);
      return (result.rows ?? []).map(mapHistoryEventRow);
    } catch (error) {
      console.error('[mst-assignments] history read failed', error instanceof Error ? error.message : error);
      return [];
    }
  }

  async readHistoryEntriesForTaxCode(taxCode: string, limit = 500): Promise<unknown[]> {
    try {
      const result = await this.pool.query<MstEventRow>(READ_MST_HISTORY_FOR_TAX_CODE_SQL, [taxCode, limit]);
      return (result.rows ?? []).map(mapHistoryEventRow);
    } catch (error) {
      console.error('[mst-assignments] history read failed', error instanceof Error ? error.message : error);
      return [];
    }
  }
}

// Phép chiếu một dòng sự kiện sang dạng `mst_history_v1` — dùng chung cho đường đọc toàn bảng và đọc theo MST.
function mapHistoryEventRow(row: MstEventRow): unknown {
  const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Record<string, unknown>;
  return {
    id: `mst-evt-${row.id}`,
    mst: normalizeText(row.tax_code),
    field: normalizeText(payload.field),
    from: normalizeText(payload.from),
    to: normalizeText(payload.to),
    actor: normalizeText(row.actor_username),
    timestamp: row.occurred_at instanceof Date ? row.occurred_at.toISOString() : normalizeText(row.occurred_at),
    rowKey: normalizeText(payload.rowKey),
    type: normalizeText(row.event_type),
  };
}

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
