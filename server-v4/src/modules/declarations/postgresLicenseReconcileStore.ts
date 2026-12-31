import type { Pool } from 'pg';

import { withPgTransaction } from '../../persistence/postgresTransaction.js';
import type { ReconcileCandidate, ReconcileChange, ReconcileMode } from './licenseReconcilePlan.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

/** Phạm vi đọc ứng viên: khoảng ngày, danh sách khóa tờ khai, hoặc "từ ngày" (đổi quy tắc, backfill). */
export type ReconcileScope =
  | { kind: 'range'; from: string | null; to: string | null }
  | { kind: 'keys'; keys: string[] }
  | { kind: 'from'; from: string | null };

export type ReconcilePage = { afterId: string; limit: number };

export type ApplyReconcileInput = {
  changes: ReconcileChange[];
  stamps: ReconcileChange[];
  ruleStamp: string;
  mode: ReconcileMode;
  actor: string;
  now: string;
};

// SQL của đối chiếu giấy phép (design 4.2). Khóa tờ khai theo đúng format của mapImportedDeclaration.
const DECLARATION_KEY_SQL = "d.declaration_no || '_' || COALESCE(d.branch_code, '')";

// Mã đọc ra dạng đã chuẩn hóa (viết hoa, bỏ khoảng trắng hai đầu) để so được với kết quả của
// reconcileLicenseCodes — nếu so mã thô thì một mã lưu chữ thường sẽ bị coi là "cần đổi" mãi mãi.
const NORMALIZED_CODE_SQL = 'upper(btrim(dlc.code))';

const READ_CANDIDATES_SELECT_SQL =
  'SELECT d.id::text AS id, ' +
  `${DECLARATION_KEY_SQL} AS key, ` +
  "COALESCE(d.declaration_no, '') AS declaration_no, " +
  "COALESCE(to_char(d.declared_at, 'YYYY-MM-DD'), '') AS declared_at, " +
  "COALESCE(d.tax_code, '') AS tax_code, " +
  "COALESCE(d.agency_text, '') AS agency_text, " +
  'd.declaration_no_raw, d.payer_decision, d.staff_name_snapshot, d.team_name_snapshot, d.xmin::text AS row_version, ' +
  'd.reviewed, ' +
  'd.license_count, ' +
  `COALESCE(array_agg(DISTINCT ${NORMALIZED_CODE_SQL}) FILTER (WHERE dlc.code IS NOT NULL AND btrim(dlc.code) <> ''), ARRAY[]::text[]) AS source_codes, ` +
  `COALESCE(array_agg(DISTINCT ${NORMALIZED_CODE_SQL}) FILTER (WHERE dlc.code IS NOT NULL AND btrim(dlc.code) <> '' AND dlc.is_excluded), ARRAY[]::text[]) AS excluded_codes, ` +
  "COALESCE(d.license_rule_stamp, '') AS rule_stamp " +
  'FROM declarations d ' +
  'LEFT JOIN declaration_license_codes dlc ON dlc.declaration_id = d.id ' +
  'WHERE d.deleted_at IS NULL AND d.id::text > $1 ';

// Phân trang keyset theo id: không bao giờ nạp mọi tờ khai vào bộ nhớ (R4.4).
const READ_CANDIDATES_TAIL_SQL = 'GROUP BY d.id, d.xmin::text ORDER BY d.id::text LIMIT $2';

const FROM_DATE_FILTER_SQL = 'AND ($3::date IS NULL OR d.declared_at >= $3::date) ';

const READ_CANDIDATES_BY_RANGE_SQL =
  READ_CANDIDATES_SELECT_SQL +
  FROM_DATE_FILTER_SQL +
  'AND ($4::date IS NULL OR d.declared_at <= $4::date) ' +
  READ_CANDIDATES_TAIL_SQL;

const READ_CANDIDATES_FROM_DATE_SQL = READ_CANDIDATES_SELECT_SQL + FROM_DATE_FILTER_SQL + READ_CANDIDATES_TAIL_SQL;

const READ_CANDIDATES_BY_KEYS_SQL =
  READ_CANDIDATES_SELECT_SQL + `AND (${DECLARATION_KEY_SQL}) = ANY($3::text[]) ` + READ_CANDIDATES_TAIL_SQL;

// Ghi số giấy phép + dấu + thời điểm cho mọi tờ của lô. Chốt chặn lần hai sau classify: không bao giờ
// chạm tờ đã xóa hoặc đổi đại lý. Tờ đã rà soát chỉ được ghi khi backfill ($5).
// Hai bước sau (cờ loại trừ, sự kiện) chỉ áp dụng với các id thực sự được ghi.
const UPDATE_DECLARATIONS_SQL =
  'UPDATE declarations d SET license_count = u.license_count, license_rule_stamp = $3, ' +
  'license_reconciled_at = $4::timestamptz ' +
  'FROM unnest($1::text[], $2::int[], $6::text[], $7::text[]) AS u(id, license_count, agency_text, row_version) ' +
  'WHERE d.id::text = u.id AND d.deleted_at IS NULL AND (d.reviewed = FALSE OR $5::boolean) ' +
  'AND d.agency_text = u.agency_text ' +
  'AND (u.row_version IS NULL OR d.xmin::text = u.row_version) ' +
  'RETURNING d.id::text AS id';

// Viết lại cờ loại trừ của từng mã: mỗi id một mảng JSON các mã bị loại trừ sau đối chiếu.
const UPDATE_LICENSE_CODES_SQL =
  'UPDATE declaration_license_codes c SET is_excluded = ' +
  '(upper(btrim(c.code)) = ANY(ARRAY(SELECT jsonb_array_elements_text(u.excluded::jsonb)))) ' +
  'FROM unnest($1::text[], $2::text[]) AS u(id, excluded) ' +
  'WHERE c.declaration_id::text = u.id';

const INSERT_RECONCILE_EVENTS_SQL =
  'INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at) ' +
  "SELECT u.id, 'license_reconcile', u.payload::jsonb, $3, $4::timestamptz " +
  'FROM unnest($1::text[], $2::text[]) AS u(id, payload)';

const MARK_MANUAL_SQL =
  "UPDATE declarations SET license_rule_stamp = 'manual', license_reconciled_at = $2::timestamptz " +
  'WHERE id::text = ANY($1::text[]) AND deleted_at IS NULL';

type CandidateRow = {
  declaration_no_raw?: unknown;
  payer_decision?: unknown;
  staff_name_snapshot?: unknown;
  team_name_snapshot?: unknown;
  row_version?: unknown;
  id?: unknown;
  key?: unknown;
  declaration_no?: unknown;
  declared_at?: unknown;
  tax_code?: unknown;
  agency_text?: unknown;
  reviewed?: unknown;
  license_count?: unknown;
  source_codes?: unknown;
  excluded_codes?: unknown;
  rule_stamp?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

const toBoolean = (value: unknown): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return ['true', '1', 't'].includes(value.trim().toLowerCase());
  return false;
};

const toCount = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toCodes = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((entry) => text(entry)).filter((entry) => entry !== '') : [];

function sameCodeSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false;
  const rightSet = new Set(right);
  return left.every((code) => rightSet.has(code));
}

/** Sự kiện của một tờ khai đổi kết quả đối chiếu (design mục 2); chỉ ghi trường thật sự đổi. */
function buildReconcileEventPayload(change: ReconcileChange, mode: ReconcileMode, ruleStamp: string): Record<string, unknown> {
  const changes: Array<Record<string, unknown>> = [];
  if (!sameCodeSet(change.beforeExcluded, change.afterExcluded)) {
    changes.push({ field: 'licenseExcludedCodes', before: change.beforeExcluded, after: change.afterExcluded });
  }
  if (change.beforeCount !== change.afterCount) {
    changes.push({ field: 'license_count', before: change.beforeCount, after: change.afterCount });
  }
  const payload: Record<string, unknown> = { key: change.key, source: 'license_reconcile', mode, ruleStamp, changes };
  if (change.overrodeManual) payload.overrodeManual = true;
  return payload;
}

/**
 * Đọc và ghi kết quả đối chiếu giấy phép (design 4.2). Store không tự phân lớp: service đọc từng
 * trang ứng viên, phân lớp bằng classifyLicenseReconcile rồi đưa danh sách cần ghi vào applyChanges.
 */
export class PostgresLicenseReconcileStore {
  constructor(private readonly pool: PoolLike, private readonly inBatch = false) {}

  async atomic<T>(work: (store: PostgresLicenseReconcileStore) => Promise<T>): Promise<T> {
    return withPgTransaction(this.pool, async client =>
      work(new PostgresLicenseReconcileStore(client, true)));
  }

  async readCandidates(scope: ReconcileScope, page: ReconcilePage): Promise<ReconcileCandidate[]> {
    const result =
      scope.kind === 'keys'
        ? await this.pool.query<CandidateRow>(READ_CANDIDATES_BY_KEYS_SQL, [page.afterId, page.limit, scope.keys])
        : scope.kind === 'from'
          ? await this.pool.query<CandidateRow>(READ_CANDIDATES_FROM_DATE_SQL, [page.afterId, page.limit, scope.from])
          : await this.pool.query<CandidateRow>(READ_CANDIDATES_BY_RANGE_SQL, [
              page.afterId,
              page.limit,
              scope.from,
              scope.to,
            ]);

    return (result.rows ?? []).map((row) => ({
      id: text(row.id),
      key: text(row.key),
      declaration_no: text(row.declaration_no),
      declaration_no_raw: text(row.declaration_no_raw),
      payer_decision: row.payer_decision,
      staff_name_snapshot: text(row.staff_name_snapshot),
      team_name_snapshot: text(row.team_name_snapshot),
      row_version: text(row.row_version),
      declared_at: text(row.declared_at),
      tax_code: text(row.tax_code),
      agency_text: typeof row.agency_text === 'string' ? row.agency_text : '',
      reviewed: toBoolean(row.reviewed),
      license_count: toCount(row.license_count),
      source_codes: toCodes(row.source_codes),
      excluded_codes: toCodes(row.excluded_codes),
      rule_stamp: text(row.rule_stamp),
    }));
  }

  /** Ghi một lô trong MỘT transaction; lỗi ở bất kỳ câu lệnh nào thì ROLLBACK cả lô và ném lỗi. */
  async applyChanges(input: ApplyReconcileInput): Promise<{ changed: number; stamped: number }> {
    const targets = [...input.changes, ...input.stamps];
    if (targets.length === 0) {
      return { changed: 0, stamped: 0 };
    }

    const write = async (client: Pick<PoolLike, 'query'>) => {
      const updated = await client.query<{ id?: unknown }>(UPDATE_DECLARATIONS_SQL, [
        targets.map((change) => change.id),
        targets.map((change) => change.afterCount),
        input.ruleStamp,
        input.now,
        input.mode === 'backfill',
        targets.map((change) => change.agencyText),
        targets.map((change) => change.rowVersion ?? null),
      ]);
      const writtenIds = new Set((updated.rows ?? []).map((row) => text(row.id)));
      const written = input.changes.filter((change) => writtenIds.has(change.id));
      const stamped = input.stamps.filter((change) => writtenIds.has(change.id)).length;

      if (written.length > 0) {
        const ids = written.map((change) => change.id);
        await client.query(UPDATE_LICENSE_CODES_SQL, [ids, written.map((change) => JSON.stringify(change.afterExcluded))]);
        await client.query(INSERT_RECONCILE_EVENTS_SQL, [
          ids,
          written.map((change) => JSON.stringify(buildReconcileEventPayload(change, input.mode, input.ruleStamp))),
          input.actor,
          input.now,
        ]);
      }

      return { changed: written.length, stamped };
    };
    return this.inBatch ? write(this.pool) : withPgTransaction(this.pool, write);
  }

  /** Đánh dấu tờ khai có giấy phép sửa tay (T4); trả số dòng được ghi. */
  async markManual(ids: string[], now: string): Promise<number> {
    if (ids.length === 0) {
      return 0;
    }
    const result = await this.pool.query(MARK_MANUAL_SQL, [ids, now]);
    return result.rowCount ?? 0;
  }
}
