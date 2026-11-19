import type { Pool } from 'pg';

import { normalizeStr } from '../../legacy/legacy-normalizers.js';
import { withPgTransaction, type PgTransactionClient } from '../../persistence/postgresTransaction.js';
import {
  applyDuplicateMarks,
  createEmptyDuplicateResult,
  DUPLICATE_REVIEW_MARKS_KEY,
  duplicateRemoveReason,
  normalizeDuplicateReviewMarks,
  prepareDuplicateGroups,
} from './duplicateResolution.js';
import {
  type DeclarationLifecycleOutcome,
  type DeclarationLifecycleStore,
  type DeclarationLifecycleTarget,
  type DuplicateResolutionGroup,
  type DuplicateResolutionResult,
  type DuplicateReviewMarks,
} from './declarationLifecycleStore.js';
import type { DeclarationActor } from './declarationsStore.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

type DeclarationLifecycleRow = {
  id?: unknown;
  tax_code?: unknown;
  company_name?: unknown;
  is_deleted?: unknown;
};

const SELECT_DECLARATIONS_BY_IDENTITY_SQL =
  'SELECT id::text AS id, tax_code, company_name, (deleted_at IS NOT NULL) AS is_deleted ' +
  'FROM declarations ' +
  'WHERE declaration_no = $1 AND branch_code = $2 ' +
  'ORDER BY declared_at DESC, id DESC';

const SOFT_DELETE_DECLARATION_SQL =
  'UPDATE declarations SET deleted_at = $3::timestamptz ' +
  'WHERE declaration_no = $1 AND branch_code = $2 AND deleted_at IS NULL';

const RESTORE_DECLARATION_SQL =
  'UPDATE declarations SET deleted_at = NULL ' +
  'WHERE declaration_no = $1 AND branch_code = $2 AND deleted_at IS NOT NULL';

const DELETE_LICENSE_CODES_BY_ID_SQL =
  'DELETE FROM declaration_license_codes WHERE declaration_id::text = $1';

const DELETE_DECLARATION_BY_ID_SQL = 'DELETE FROM declarations WHERE id::text = $1';

const INSERT_DECLARATION_EVENT_SQL =
  'INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at) ' +
  'VALUES ($1, $2, $3::jsonb, $4, $5::timestamptz)';

const MARK_REVIEWED_SQL =
  'UPDATE declarations ' +
  'SET reviewed = TRUE, reviewed_at = $3::timestamptz, reviewed_by = $4 ' +
  'WHERE deleted_at IS NULL AND declaration_no = $1 AND branch_code = $2 AND reviewed = FALSE';

const READ_CONFIG_DOCUMENT_SQL = 'SELECT document FROM config_documents WHERE config_key = $1';

const UPSERT_CONFIG_DOCUMENT_SQL =
  'INSERT INTO config_documents (config_key, document, updated_at, updated_by_account_id) ' +
  'VALUES ($1, $2::jsonb, $3::timestamptz, $4) ' +
  'ON CONFLICT (config_key) DO UPDATE SET ' +
  'document = EXCLUDED.document, ' +
  'updated_at = EXCLUDED.updated_at, ' +
  'updated_by_account_id = EXCLUDED.updated_by_account_id';

export class PostgresDeclarationLifecycleStore implements DeclarationLifecycleStore {
  constructor(private readonly pool: PoolLike) {}

  async softDelete(
    targets: DeclarationLifecycleTarget[],
    actor: DeclarationActor,
    reason: string,
  ): Promise<DeclarationLifecycleOutcome[]> {
    const items = (Array.isArray(targets) ? targets : []).map((target) => ({
      key: `${target.key ?? ''}`,
      soTk: normalizeStr(target.soTk),
      nhanh: normalizeStr(target.nhanh),
    }));
    return withPgTransaction(this.pool, (client) => softDeleteWithin(client, items, actor, reason));
  }

  async restore(
    keys: string[],
    actor: DeclarationActor,
    reason: string,
  ): Promise<DeclarationLifecycleOutcome[]> {
    return withPgTransaction(this.pool, async (client) => {
      const outcomes: DeclarationLifecycleOutcome[] = [];
      for (const key of normalizeKeys(keys)) {
        const identity = parseLifecycleKey(key);
        const rows = identity ? await readRows(client, identity.soTk, identity.nhanh) : [];
        if (!identity || rows.length === 0) {
          outcomes.push({ key, outcome: 'not_found' });
          continue;
        }
        const deleted = rows.filter((row) => row.deleted);
        if (deleted.length === 0) {
          outcomes.push({ key, outcome: 'already' });
          continue;
        }

        const timestamp = new Date().toISOString();
        await client.query(RESTORE_DECLARATION_SQL, [identity.soTk, identity.nhanh]);
        await insertEvent(client, deleted[0].id, 'restore', actor, timestamp, {
          key,
          so_tk: identity.soTk,
          nhanh: identity.nhanh,
          mst: deleted[0].taxCode,
          ten_dn: deleted[0].company,
          type: 'restore',
          reason,
        });
        outcomes.push({ key, outcome: 'done' });
      }
      return outcomes;
    });
  }

  async hardDelete(
    keys: string[],
    actor: DeclarationActor,
    reason: string,
  ): Promise<DeclarationLifecycleOutcome[]> {
    return withPgTransaction(this.pool, async (client) => {
      const outcomes: DeclarationLifecycleOutcome[] = [];
      for (const key of normalizeKeys(keys)) {
        const identity = parseLifecycleKey(key);
        const rows = identity ? await readRows(client, identity.soTk, identity.nhanh) : [];
        if (!identity || rows.length === 0) {
          outcomes.push({ key, outcome: 'not_found' });
          continue;
        }

        const timestamp = new Date().toISOString();
        for (const row of rows) {
          await client.query(DELETE_LICENSE_CODES_BY_ID_SQL, [row.id]);
          await client.query(DELETE_DECLARATION_BY_ID_SQL, [row.id]);
        }
        await insertEvent(client, rows[0].id, 'delete.hard', actor, timestamp, {
          key,
          so_tk: identity.soTk,
          nhanh: identity.nhanh,
          mst: rows[0].taxCode,
          ten_dn: rows[0].company,
          type: 'hard',
          reason,
        });
        outcomes.push({ key, outcome: 'done' });
      }
      return outcomes;
    });
  }

  async resolveDuplicates(
    groups: DuplicateResolutionGroup[],
    actor: DeclarationActor,
  ): Promise<DuplicateResolutionResult> {
    const prepared = prepareDuplicateGroups(groups);
    const result = createEmptyDuplicateResult();
    if (prepared.length === 0) {
      return result;
    }
    return withPgTransaction(this.pool, async (client) => {
      const marks = await readMarks(client);
      const before = JSON.stringify(marks);
      const now = new Date().toISOString();

      for (const group of prepared) {
        if (group.kind === 'delete') {
          const keeper = parseLifecycleKey(group.keeperKey);
          const keeperRows = keeper ? await readRows(client, keeper.soTk, keeper.nhanh) : [];
          const keeperActive = keeperRows.find((row) => !row.deleted);
          if (!keeper || !keeperActive) {
            continue; // Không có keeper đang hoạt động thì không xóa bản sao nào.
          }
          if (group.patch) {
            await applyKeeperPatch(client, keeperActive.id, group.patch.patch);
          }
          if (group.keeperReviewed) {
            await client.query(MARK_REVIEWED_SQL, [keeper.soTk, keeper.nhanh, now, actor.username || 'system']);
          }
          const targets = group.removeKeys.flatMap((key) => {
            const identity = parseLifecycleKey(key);
            return identity ? [{ key, soTk: identity.soTk, nhanh: identity.nhanh }] : [];
          });
          const outcomes = await softDeleteWithin(client, targets, actor, duplicateRemoveReason(group.prefix));
          result.removed += outcomes.filter((entry) => entry.outcome === 'done').length;
          result.deleteGroups += 1;
        } else {
          result.reviewGroups += 1;
        }
        result.marked += applyDuplicateMarks(marks, group, actor, now);
      }

      if (JSON.stringify(marks) !== before) {
        await client.query(UPSERT_CONFIG_DOCUMENT_SQL, [
          DUPLICATE_REVIEW_MARKS_KEY,
          JSON.stringify(marks),
          now,
          actor.username || null,
        ]);
      }
      return result;
    });
  }

  async readDuplicateReviewMarks(): Promise<DuplicateReviewMarks> {
    return readMarks(this.pool);
  }
}

type Queryable = Pick<PgTransactionClient, 'query'>;

async function readMarks(db: Queryable): Promise<DuplicateReviewMarks> {
  const result = await db.query<{ document?: unknown }>(READ_CONFIG_DOCUMENT_SQL, [DUPLICATE_REVIEW_MARKS_KEY]);
  return normalizeDuplicateReviewMarks(result.rows?.[0]?.document);
}

const KEEPER_PATCH_COLUMNS: Array<[string, string]> = [
  ['staff_name_snapshot', 'staff_name_snapshot'],
  ['team_name_snapshot', 'team_name_snapshot'],
  ['agency_text', 'agency_text'],
  ['license_count', 'license_count'],
];

async function applyKeeperPatch(
  client: PgTransactionClient,
  declarationId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const sets: string[] = [];
  const params: unknown[] = [declarationId];
  for (const [field, column] of KEEPER_PATCH_COLUMNS) {
    if (patch[field] !== undefined) {
      params.push(patch[field]);
      sets.push(`${column} = $${params.length}`);
    }
  }
  if (sets.length > 0) {
    await client.query(`UPDATE declarations SET ${sets.join(', ')} WHERE id::text = $1 AND deleted_at IS NULL`, params);
  }
}

async function softDeleteWithin(
  client: PgTransactionClient,
  items: Array<{ key: string; soTk: string; nhanh: string }>,
  actor: DeclarationActor,
  reason: string,
): Promise<DeclarationLifecycleOutcome[]> {
  const outcomes: DeclarationLifecycleOutcome[] = [];
  for (const item of items) {
    const rows = await readRows(client, item.soTk, item.nhanh);
    const active = rows.filter((row) => !row.deleted);
    if (rows.length === 0 || !item.soTk) {
      outcomes.push({ key: item.key, outcome: 'not_found' });
      continue;
    }
    if (active.length === 0) {
      outcomes.push({ key: item.key, outcome: 'already' });
      continue;
    }

    const timestamp = new Date().toISOString();
    await client.query(SOFT_DELETE_DECLARATION_SQL, [item.soTk, item.nhanh, timestamp]);
    await insertEvent(client, active[0].id, 'delete.soft', actor, timestamp, {
      key: item.key,
      so_tk: item.soTk,
      nhanh: item.nhanh,
      mst: active[0].taxCode,
      ten_dn: active[0].company,
      type: 'soft',
      reason,
    });
    outcomes.push({ key: item.key, outcome: 'done' });
  }
  return outcomes;
}

type LifecycleRow = { id: string; deleted: boolean; taxCode: string; company: string };

async function readRows(
  client: PgTransactionClient,
  soTk: string,
  nhanh: string,
): Promise<LifecycleRow[]> {
  const result = await client.query<DeclarationLifecycleRow>(SELECT_DECLARATIONS_BY_IDENTITY_SQL, [
    soTk,
    nhanh,
  ]);
  return (Array.isArray(result.rows) ? result.rows : []).map((row) => ({
    id: `${row.id ?? ''}`,
    deleted: row.is_deleted === true || row.is_deleted === 't',
    taxCode: normalizeStr(row.tax_code),
    company: normalizeStr(row.company_name),
  }));
}

async function insertEvent(
  client: PgTransactionClient,
  declarationId: string,
  eventType: string,
  actor: DeclarationActor,
  timestamp: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await client.query(INSERT_DECLARATION_EVENT_SQL, [
    declarationId,
    eventType,
    JSON.stringify(payload),
    actor.username,
    timestamp,
  ]);
}

function normalizeKeys(keys: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const value of Array.isArray(keys) ? keys : []) {
    const key = `${value ?? ''}`.trim();
    if (key) {
      seen.add(key);
    }
  }
  return [...seen];
}

function parseLifecycleKey(key: string): { soTk: string; nhanh: string } | null {
  const separatorIndex = key.indexOf('_');
  if (separatorIndex <= 0) {
    return null;
  }
  const soTk = normalizeStr(key.slice(0, separatorIndex));
  const nhanh = normalizeStr(key.slice(separatorIndex + 1));
  // Hàng đồng bộ từ ECUS có thể không có chi nhánh: khóa dạng "<so_tk>_" vẫn hợp lệ (nhanh rỗng).
  return soTk ? { soTk, nhanh } : null;
}
