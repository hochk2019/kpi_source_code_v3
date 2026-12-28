import { randomUUID } from 'node:crypto';

import type { Pool } from 'pg';
import { SERVICE_PROFILES_SQL } from './postgresMstPeriodsReader.js';

import { withPgTransaction, type PgTransactionClient } from '../../persistence/postgresTransaction.js';
import {
  buildHistoryEvents,
  defaultStatus,
  makeRowKey,
  MstAssignmentsHttpError,
  planChanges,
  resolveMembers,
  validateChanges,
  type ActiveMember,
  type MstHistoryEvent,
  type StoredMstRow,
} from './mstAssignmentChanges.js';
import type { MstChange, MstRow } from './mstAssignmentSchemas.js';
import { isRegistrableTaxCode } from './mstPeriodRules.js';
import type {
  MstAssignmentsStore,
  MstBatchResult,
  MstDiscoveredTaxCodeItem,
  MstDiscoveryRegistrationResult,
  MstDiscoverySource,
} from './mstAssignmentsStore.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

// Khóa giao dịch xếp hàng các lệnh ghi gán MST. Lưu Tổ đội lấy khóa `team_roster` trước rồi mới tới khóa này.
export const LOCK_MST_ASSIGNMENTS_SQL = "SELECT pg_advisory_xact_lock(hashtext('mst_assignments'))";

// Phép chiếu của bộ đọc (tên qua khóa ngoại, không còn thì theo tên chụp lại), kèm mã dòng.
export const MST_ROW_PROJECTION_SQL =
  'SELECT ma.id AS id, ma.tax_code AS mst, ma.company_name AS company, ' +
  "COALESCE(NULLIF(im.full_name, ''), ma.person_import_name, '') AS person_import, " +
  "COALESCE(NULLIF(em.full_name, ''), ma.person_export_name, '') AS person_export, " +
  "COALESCE(NULLIF(t.name, ''), ma.team_name, '') AS team, " +
  "COALESCE(lower(ma.valid_during)::text, '') AS effective_from, " +
  "CASE WHEN upper_inf(ma.valid_during) THEN '' ELSE COALESCE((upper(ma.valid_during) - 1)::text, '') END AS effective_to, " +
  "COALESCE(ma.status, '') AS status " +
  'FROM mst_assignments ma ' +
  'LEFT JOIN team_members im ON im.id = ma.import_member_id ' +
  'LEFT JOIN team_members em ON em.id = ma.export_member_id ' +
  'LEFT JOIN teams t ON t.id = ma.team_id';

const MST_ROW_ORDER_SQL = ' ORDER BY ma.tax_code ASC, lower(ma.valid_during) ASC NULLS FIRST, upper(ma.valid_during) ASC NULLS LAST';
const READ_ROWS_FOR_TAX_CODES_SQL = `${MST_ROW_PROJECTION_SQL} WHERE ma.tax_code = ANY($1::text[])${MST_ROW_ORDER_SQL}`;
const READ_ALL_ROWS_SQL = `${MST_ROW_PROJECTION_SQL}${MST_ROW_ORDER_SQL}`;

export const READ_ACTIVE_MEMBERS_SQL =
  'SELECT tm.id, tm.full_name, tm.team_id, t.name AS team_name FROM team_members tm JOIN teams t ON t.id = tm.team_id ' +
  "WHERE tm.snapshot_key = 'active' AND tm.active = 1 ORDER BY t.sort_order, tm.sort_order";

const VALID_DURING_SQL = "daterange(NULLIF(u.effective_from, '')::date, NULLIF(u.effective_to, '')::date, '[]')";
const UNNEST_ROWS_SQL =
  'FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[]) ' +
  'AS u(id, tax_code, company, import_member_id, export_member_id, team_id, person_import, person_export, team, effective_from, effective_to, status)';

const INSERT_ROWS_SQL =
  'INSERT INTO mst_assignments (id, tax_code, company_name, import_member_id, export_member_id, team_id, ' +
  'person_import_name, person_export_name, team_name, valid_during, status, created_by_username, updated_by_username) ' +
  `SELECT u.id, u.tax_code, u.company, u.import_member_id, u.export_member_id, u.team_id, u.person_import, u.person_export, u.team, ${VALID_DURING_SQL}, u.status, $13, $13 ` +
  UNNEST_ROWS_SQL;

const UPDATE_ROWS_SQL =
  'UPDATE mst_assignments ma SET company_name = u.company, import_member_id = u.import_member_id, export_member_id = u.export_member_id, ' +
  'team_id = u.team_id, person_import_name = u.person_import, person_export_name = u.person_export, team_name = u.team, ' +
  `valid_during = ${VALID_DURING_SQL}, status = u.status, updated_by_username = $13 ` +
  `${UNNEST_ROWS_SQL} WHERE ma.id = u.id`;

const DELETE_ROWS_SQL = 'DELETE FROM mst_assignments WHERE id = ANY($1::text[])';

export const INSERT_MST_EVENTS_SQL =
  'INSERT INTO mst_assignment_events (assignment_id, tax_code, event_type, payload, actor_username, occurred_at) ' +
  'SELECT u.assignment_id, u.tax_code, u.event_type, u.payload::jsonb, $5, $6::timestamptz ' +
  'FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) AS u(assignment_id, tax_code, event_type, payload)';

const SYNC_COMPANY_NAMES_SQL =
  'UPDATE mst_assignments ma SET company_name = u.company, updated_by_username = $3 ' +
  'FROM unnest($1::text[], $2::text[]) AS u(tax_code, company) ' +
  'WHERE ma.tax_code = u.tax_code AND ma.company_name <> u.company';

// Registration is idempotent: the NOT EXISTS guard never inserts an MST that already has any period.
const INSERT_DISCOVERED_ROWS_SQL =
  'INSERT INTO mst_assignments (id, tax_code, company_name, person_import_name, person_export_name, team_name, ' +
  'valid_during, status, origin, created_by_username, updated_by_username) ' +
  "SELECT u.id, u.tax_code, u.company, '', '', '', daterange(NULL, NULL), 'Chưa gán nhân viên', 'import', $4, $4 " +
  'FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, tax_code, company) ' +
  'WHERE NOT EXISTS (SELECT 1 FROM mst_assignments m WHERE m.tax_code = u.tax_code) ' +
  `AND u.tax_code NOT IN (${SERVICE_PROFILES_SQL}) ` +
  'RETURNING id, tax_code';

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function toMstRow(row: Record<string, unknown>): MstRow {
  return {
    mst: text(row.mst),
    company: text(row.company),
    person_import: text(row.person_import),
    person_export: text(row.person_export),
    team: text(row.team),
    effective_from: text(row.effective_from),
    effective_to: text(row.effective_to),
    status: text(row.status),
  };
}

export async function readAllMstRows(client: PgTransactionClient): Promise<MstRow[]> {
  const result = await client.query<Record<string, unknown>>(READ_ALL_ROWS_SQL);
  return (result.rows ?? []).map(toMstRow);
}

/** Ghi sự kiện lịch sử theo lô (một câu). */
export async function insertMstEvents(client: PgTransactionClient, events: readonly MstHistoryEvent[]): Promise<void> {
  if (!events.length) return;
  await client.query(INSERT_MST_EVENTS_SQL, [
    events.map((event) => event.assignmentId),
    events.map((event) => event.taxCode),
    events.map((event) => event.eventType),
    events.map((event) => JSON.stringify(event.payload)),
    events[0].actor,
    events[0].occurredAt,
  ]);
}

function dedupeRegistrableItems(items: readonly MstDiscoveredTaxCodeItem[]): MstDiscoveredTaxCodeItem[] {
  const seen = new Set<string>();
  const result: MstDiscoveredTaxCodeItem[] = [];
  for (const item of items) {
    const mst = text(item.mst);
    if (!isRegistrableTaxCode(mst) || seen.has(mst)) continue;
    seen.add(mst);
    result.push({ mst, company: text(item.company) });
  }
  return result;
}

function registrationHistoryDestination(source: MstDiscoverySource): string {
  return source === 'scan' ? 'scan' : `import:${source}`;
}

/** Tham số của một lô dòng cho câu INSERT/UPDATE dùng unnest: mỗi cột một mảng. */
function toRowArrays(entries: ReadonlyArray<{ id: string; row: MstRow }>, members: readonly ActiveMember[], actor: string): unknown[] {
  const resolved = entries.map(({ row }) => resolveMembers(row, members));
  return [
    entries.map((entry) => entry.id),
    entries.map((entry) => entry.row.mst),
    entries.map((entry) => entry.row.company),
    resolved.map((entry) => entry.import_member_id),
    resolved.map((entry) => entry.export_member_id),
    resolved.map((entry) => entry.team_id),
    entries.map((entry) => entry.row.person_import),
    entries.map((entry) => entry.row.person_export),
    entries.map((entry) => entry.row.team),
    entries.map((entry) => entry.row.effective_from),
    entries.map((entry) => entry.row.effective_to),
    entries.map((entry) => defaultStatus(entry.row)),
    actor,
  ];
}

export class PostgresMstAssignmentsStore implements MstAssignmentsStore {
  constructor(private readonly pool: PoolLike) {}

  async applyChanges(input: { changes: MstChange[]; actor: string; now: string }): Promise<MstBatchResult> {
    validateChanges(input.changes);
    const taxCodes = [...new Set(input.changes.map((change) => (change.op === 'delete' ? change.key.mst : change.row.mst)))];
    for (const change of input.changes) {
      if (change.op === 'update' && !taxCodes.includes(change.key.mst)) taxCodes.push(change.key.mst);
    }

    try {
      return await withPgTransaction(this.pool, async (client) => {
        await client.query(LOCK_MST_ASSIGNMENTS_SQL);
        const current = await client.query<Record<string, unknown>>(READ_ROWS_FOR_TAX_CODES_SQL, [taxCodes]);
        const members = await client.query<ActiveMember>(READ_ACTIVE_MEMBERS_SQL);
        const currentRows: StoredMstRow[] = (current.rows ?? []).map((row) => ({ id: text(row.id), ...toMstRow(row) }));
        const plan = planChanges(currentRows, input.changes);

        // Xóa trước để khóa của dòng vừa xóa dùng lại được ngay trong cùng lô.
        if (plan.deletes.length) {
          await client.query(DELETE_ROWS_SQL, [plan.deletes.map((entry) => entry.id)]);
        }
        const inserts = plan.inserts.map((entry) => ({ id: randomUUID(), row: entry.row }));
        if (inserts.length) {
          await client.query(INSERT_ROWS_SQL, toRowArrays(inserts, members.rows ?? [], input.actor));
        }
        if (plan.updates.length) {
          await client.query(UPDATE_ROWS_SQL, toRowArrays(plan.updates, members.rows ?? [], input.actor));
        }

        // Sự kiện của dòng mới gắn với mã dòng vừa tạo.
        const insertIdByKey = new Map(inserts.map((entry) => [makeRowKey(entry.row), entry.id]));
        const events = buildHistoryEvents(plan, input.actor, input.now).map((event) =>
          event.assignmentId ? event : { ...event, assignmentId: insertIdByKey.get(event.payload.rowKey) ?? '' },
        );
        await insertMstEvents(client, events);

        return {
          created: plan.inserts.length,
          updated: plan.updates.length,
          deleted: plan.deletes.length,
          historyCount: events.length,
          rows: await readAllMstRows(client),
        };
      });
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === '23505') {
        throw new MstAssignmentsHttpError(409, 'mst_row_conflict', 'MST và ngày áp dụng trùng với dòng khác. Vui lòng tải lại trang và thử lại.');
      }
      // Trigger trg_mst_assignments_no_overlap (migration 016) là phòng tuyến cuối: lô đã qua kiểm tra
      // của planChanges mà DB vẫn báo chồng ngày thì dữ liệu đã đổi giữa hai lần đọc.
      if ((error as { code?: unknown } | null)?.code === '23P01') {
        throw new MstAssignmentsHttpError(409, 'mst_period_overlap', 'Giai đoạn chồng ngày với giai đoạn khác của cùng MST. Tải lại trang và thử lại.');
      }
      throw error;
    }
  }

  async registerDiscoveredTaxCodes(input: {
    items: MstDiscoveredTaxCodeItem[];
    actor: string;
    source: MstDiscoverySource;
    now: string;
  }): Promise<MstDiscoveryRegistrationResult> {
    const items = dedupeRegistrableItems(input.items);
    return withPgTransaction(this.pool, async (client) => {
      await client.query(LOCK_MST_ASSIGNMENTS_SQL);

      let insertedRows: Array<{ id?: unknown; tax_code?: unknown }> = [];
      if (items.length > 0) {
        const inserted = await client.query<{ id?: unknown; tax_code?: unknown }>(INSERT_DISCOVERED_ROWS_SQL, [
          items.map(() => randomUUID()),
          items.map((item) => item.mst),
          items.map((item) => item.company),
          input.actor,
        ]);
        insertedRows = inserted.rows ?? [];
      }

      const destination = registrationHistoryDestination(input.source);
      const events: MstHistoryEvent[] = insertedRows.map((inserted) => {
        const mst = text(inserted.tax_code);
        return {
          assignmentId: text(inserted.id),
          taxCode: mst,
          eventType: 'create' as const,
          payload: {
            field: 'origin',
            from: '',
            to: destination,
            rowKey: makeRowKey({ mst, effective_from: '', effective_to: '' }),
            mst,
          },
          actor: input.actor,
          occurredAt: input.now,
        };
      });
      await insertMstEvents(client, events);

      return {
        added: insertedRows.map((row) => text(row.tax_code)),
        rows: await readAllMstRows(client),
      };
    });
  }

  async syncCompanyNames(input: {
    items: Array<{ mst: string; company: string }>;
    actor: string;
  }): Promise<{ updated: number; rows: MstRow[] }> {
    return withPgTransaction(this.pool, async (client) => {
      await client.query(LOCK_MST_ASSIGNMENTS_SQL);
      // Tên công ty không phải trường theo dõi nên không ghi lịch sử (như trước đây).
      const result = await client.query(SYNC_COMPANY_NAMES_SQL, [
        input.items.map((item) => item.mst),
        input.items.map((item) => item.company),
        input.actor,
      ]);
      return { updated: result.rowCount ?? 0, rows: await readAllMstRows(client) };
    });
  }
}
