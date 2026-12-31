import type { Pool } from 'pg';

import type { BusinessSnapshotSourceKind } from '../../persistence/businessSnapshotReader.js';
import type { DeclarationAsyncReader } from './declarationAsyncReader.js';
import { soTksFromKeys } from './declarationsImportBranchAlias.js';

type PoolLike = Pick<Pool, 'query'>;

export type CanonicalDeclarationRow = {
  declaration_id?: unknown;
  declaration_no?: unknown;
  declaration_no_raw?: unknown;
  branch_code?: unknown;
  declared_at?: unknown;
  tax_code?: unknown;
  company_name?: unknown;
  customs_type_code?: unknown;
  item_count?: unknown;
  license_count?: unknown;
  staff_name_snapshot?: unknown;
  team_name_snapshot?: unknown;
  agency_text?: unknown;
  payer_state?: string;
  payer_tax_code?: string;
  payer_candidates?: unknown;
  allow_direct?: boolean;
  payer_suggestion?: string;
  is_export?: unknown;
  co_line_count?: unknown;
  reviewed?: unknown;
  reviewed_at?: unknown;
  reviewed_by?: unknown;
  license_codes?: unknown;
  license_source_codes?: unknown;
  license_excluded_codes?: unknown;
  license_rule_stamp?: unknown;
  license_reconciled_at?: unknown;
  customs_office_code?: unknown;
  customs_office_name?: unknown;
  customs_channel?: unknown;
};

export const READ_CANONICAL_DECLARATION_ROWS_SQL =
  'SELECT ' +
  "d.id::text AS declaration_id, " +
  "COALESCE(d.declaration_no, '') AS declaration_no, " +
  "COALESCE(d.declaration_no_raw, '') AS declaration_no_raw, " +
  "COALESCE(d.branch_code, '') AS branch_code, " +
  "COALESCE(to_char(d.declared_at, 'YYYY-MM-DD'), '') AS declared_at, " +
  "COALESCE(d.tax_code, '') AS tax_code, " +
  "COALESCE(d.company_name, '') AS company_name, " +
  "COALESCE(d.customs_type_code, '') AS customs_type_code, " +
  'd.item_count, ' +
  'd.license_count, ' +
  "COALESCE(d.staff_name_snapshot, '') AS staff_name_snapshot, " +
  "COALESCE(d.team_name_snapshot, '') AS team_name_snapshot, " +
  "COALESCE(d.agency_text, '') AS agency_text, " +
  "d.payer_decision->>'state' AS payer_state, d.payer_decision#>>'{candidates,0,name}' AS payer_suggestion, " +
  "d.payer_decision->>'payerTaxCode' AS payer_tax_code, d.payer_decision->'candidates' AS payer_candidates, " +
  "d.payer_decision->'direct' AS allow_direct, " +
  'd.is_export, ' +
  'd.co_line_count, ' +
  'd.reviewed, ' +
  'd.reviewed_at::text AS reviewed_at, ' +
  "COALESCE(d.reviewed_by, '') AS reviewed_by, " +
  `COALESCE(
     array_agg(DISTINCT dlc.code) FILTER (WHERE dlc.code IS NOT NULL AND dlc.code <> '' AND NOT dlc.is_excluded),
     ARRAY[]::text[]
   ) AS license_codes, ` +
  `COALESCE(
     array_agg(DISTINCT dlc.code) FILTER (WHERE dlc.code IS NOT NULL AND dlc.code <> ''),
     ARRAY[]::text[]
   ) AS license_source_codes, ` +
  `COALESCE(
     array_agg(DISTINCT dlc.code) FILTER (WHERE dlc.code IS NOT NULL AND dlc.code <> '' AND dlc.is_excluded),
     ARRAY[]::text[]
   ) AS license_excluded_codes, ` +
  "COALESCE(d.license_rule_stamp, '') AS license_rule_stamp, " +
  "COALESCE(d.customs_office_code, '') AS customs_office_code, " +
  "COALESCE(d.customs_office_name, '') AS customs_office_name, " +
  "COALESCE(d.customs_channel, '') AS customs_channel, " +
  // license_reconciled_at phải đứng CUỐI select: postgresDeclarationPageStore chèn cột bằng
  // anchor chuỗi 'license_reconciled_at FROM declarations d' và 'd.license_reconciled_at ORDER BY'.
  'd.license_reconciled_at::text AS license_reconciled_at ' +
  'FROM declarations d ' +
  'LEFT JOIN declaration_license_codes dlc ON dlc.declaration_id = d.id ' +
  'WHERE d.deleted_at IS NULL ' +
  'GROUP BY d.id, d.declaration_no, d.declaration_no_raw, d.branch_code, d.declared_at, d.tax_code, d.company_name, d.customs_type_code, d.item_count, d.license_count, d.staff_name_snapshot, d.team_name_snapshot, d.agency_text, d.is_export, d.co_line_count, d.reviewed, d.reviewed_at, d.reviewed_by, d.license_rule_stamp, d.customs_office_code, d.customs_office_name, d.customs_channel, d.license_reconciled_at ' +
  'ORDER BY d.declared_at DESC, d.declaration_no DESC, d.branch_code DESC';

const SO_TK_QUERY_BATCH_SIZE = 500;

const READ_DECLARATION_ROWS_BY_SO_TK_SQL = READ_CANONICAL_DECLARATION_ROWS_SQL.replace(
  'WHERE d.deleted_at IS NULL',
  'WHERE d.deleted_at IS NULL AND d.declaration_no = ANY($1::text[])',
);

const READ_DECLARATION_ROWS_IN_RANGE_SQL = READ_CANONICAL_DECLARATION_ROWS_SQL.replace(
  'WHERE d.deleted_at IS NULL',
  'WHERE d.deleted_at IS NULL AND d.declared_at >= $1::date AND d.declared_at <= $2::date',
);

const READ_DELETED_DECLARATION_KEYS_SQL =
  "SELECT DISTINCT declaration_no || '_' || branch_code AS key FROM declarations " +
  "WHERE deleted_at IS NOT NULL AND declaration_no || '_' || branch_code = ANY($1::text[])";

// Nhật ký cũ có thể chỉ còn id dạng decl-<số> hoặc decl-<số>-<nhánh>.
const READ_ECUS_DELETED_KEYS_SQL = `
  WITH hard AS (
    SELECT COALESCE(
      NULLIF(payload->>'key', ''),
      NULLIF(payload->>'so_tk', '') || '_' || COALESCE(payload->>'nhanh', ''),
      CASE WHEN declaration_id ~ '^decl-[0-9]+([-_].*)?$'
        THEN substring(declaration_id FROM '^decl-([0-9]+)') || '_' ||
             regexp_replace(declaration_id, '^decl-[0-9]+[-_]?', '') END
    ) AS key
    FROM declaration_events WHERE event_type = 'delete.hard'
  )
  SELECT declaration_no || '_' || branch_code AS key FROM declarations
  WHERE deleted_at IS NOT NULL AND declaration_no = ANY($1::text[])
  UNION
  SELECT key FROM hard WHERE split_part(key, '_', 1) = ANY($1::text[])`;

export class PostgresDeclarationAsyncReader implements DeclarationAsyncReader {
  private readonly sourceKind: Extract<BusinessSnapshotSourceKind, 'dual-write' | 'relational-store'>;

  constructor(
    private readonly fallbackReader: DeclarationAsyncReader,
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

  async readDeclarationRows(): Promise<unknown[]> {
    try {
      const canonicalResult = await this.pool.query<CanonicalDeclarationRow>(READ_CANONICAL_DECLARATION_ROWS_SQL);
      const canonicalRows = Array.isArray(canonicalResult.rows)
        ? canonicalResult.rows.map((row) => buildCanonicalDeclaration(row))
        : [];

      if (canonicalRows.length > 0) {
        return canonicalRows;
      }
    } catch {
      // Fall back to the compatibility reader when canonical Postgres declaration rows are unavailable.
    }

    return this.fallbackReader.readDeclarationRows();
  }

  async readDeclarationRowsInRange(from: string, to: string): Promise<unknown[]> {
    const fromIso = `${from ?? ''}`.trim();
    const toIso = `${to ?? ''}`.trim();
    if (!fromIso || !toIso) {
      return this.readDeclarationRows();
    }

    try {
      const canonicalResult = await this.pool.query<CanonicalDeclarationRow>(READ_DECLARATION_ROWS_IN_RANGE_SQL, [
        fromIso,
        toIso,
      ]);
      if (Array.isArray(canonicalResult.rows)) {
        const canonicalRows = canonicalResult.rows.map((row) => buildCanonicalDeclaration(row));
        if (canonicalRows.length > 0) {
          return canonicalRows;
        }
        if (this.sourceKind === 'relational-store') {
          return [];
        }
      }
    } catch {
      // Fall back below when the range query is unavailable.
    }

    const rows = await this.readDeclarationRows();
    return rows.filter((row) => {
      const date = typeof (row as { date?: unknown })?.date === 'string' ? (row as { date: string }).date : '';
      return date >= fromIso && date <= toIso;
    });
  }

  // spec hq-office-stats D4: danh mục mã chi cục -> tên hiển thị.
  // Môi trường chưa chạy migration 025 (hoặc fallback SQLite) trả rỗng — read model
  // vẫn hoạt động với displayName fallback về mã.
  async readHqOfficeCatalog(): Promise<Array<{ maHq: string; displayName: string }>> {
    try {
      const result = await this.pool.query<{ ma_hq: unknown; display_name: unknown }>(
        "SELECT ma_hq, display_name FROM hq_office_catalog WHERE COALESCE(ma_hq, '') <> ''",
      );
      return (Array.isArray(result.rows) ? result.rows : [])
        .map((row) => ({
          maHq: normalizeText(row?.ma_hq).toUpperCase(),
          displayName: normalizeText(row?.display_name),
        }))
        .filter((row) => row.maHq.length > 0);
    } catch {
      return [];
    }
  }

  async readDeclarationRowsByKeys(keys: string[]): Promise<unknown[]> {
    if (!keys.length) {
      return [];
    }

    const conditions: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;

    for (const key of keys) {
      const separatorIndex = key.lastIndexOf('_');
      if (separatorIndex <= 0) continue;
      const declarationNo = key.slice(0, separatorIndex);
      const branchCode = key.slice(separatorIndex + 1);
      conditions.push(`(d.declaration_no = $${paramIndex} AND d.branch_code = $${paramIndex + 1})`);
      params.push(declarationNo, branchCode);
      paramIndex += 2;
    }

    if (conditions.length === 0) {
      return this.readDeclarationRows();
    }

    const whereClause = `WHERE d.deleted_at IS NULL AND (${conditions.join(' OR ')})`;
    const sql = READ_CANONICAL_DECLARATION_ROWS_SQL.replace(
      'WHERE d.deleted_at IS NULL',
      whereClause,
    );

    try {
      const result = await this.pool.query<CanonicalDeclarationRow>(sql, params);
      return Array.isArray(result.rows)
        ? result.rows.map((row) => buildCanonicalDeclaration(row))
        : [];
    } catch {
      return this.readDeclarationRows();
    }
  }

  async readDeletedDeclarationKeys(keys: string[], includeHardDeleted = false): Promise<string[]> {
    const wanted = [...new Set(keys.filter(Boolean))];
    if (!wanted.length) {
      return [];
    }
    if (includeHardDeleted) {
      // Không được coi lỗi đọc nhật ký là không có tờ đã xóa.
      const result = await this.pool.query<{ key: string }>(READ_ECUS_DELETED_KEYS_SQL, [soTksFromKeys(wanted)]);
      return result.rows.map((row) => row.key);
    }
    try {
      const result = await this.pool.query<{ key: string }>(READ_DELETED_DECLARATION_KEYS_SQL, [wanted]);
      return Array.isArray(result.rows) ? result.rows.map((row) => String(row.key)) : [];
    } catch {
      return [];
    }
  }

  /** `declaration_no` lưu Số 11 (khóa `${declaration_no}_${branch_code}`); truy vấn theo lô ≤ 500 số. */
  async readDeclarationRowsBySoTk(soTks: string[]): Promise<unknown[]> {
    const wanted = [...new Set(soTks.filter(Boolean))];
    if (!wanted.length) {
      return [];
    }

    try {
      const rows: Record<string, unknown>[] = [];
      for (let start = 0; start < wanted.length; start += SO_TK_QUERY_BATCH_SIZE) {
        const batch = wanted.slice(start, start + SO_TK_QUERY_BATCH_SIZE);
        const result = await this.pool.query<CanonicalDeclarationRow>(READ_DECLARATION_ROWS_BY_SO_TK_SQL, [batch]);
        if (Array.isArray(result.rows)) {
          rows.push(...result.rows.map((row) => buildCanonicalDeclaration(row)));
        }
      }
      return rows;
    } catch {
      return this.readDeclarationRows();
    }
  }
}

export function buildCanonicalDeclaration(row: CanonicalDeclarationRow): Record<string, unknown> {
  const branch = normalizeText(row?.branch_code);
  const declaredAt = normalizeText(row?.declared_at);
  const companyName = normalizeText(row?.company_name);
  const agencyText = normalizeText(row?.agency_text);
  const coLineCount = toFiniteNumber(row?.co_line_count);
  const licenseRuleStamp = normalizeText(row?.license_rule_stamp);

  return {
    declaration_id: normalizeText(row?.declaration_id),
    declaration_no: normalizeText(row?.declaration_no),
    so_tk: normalizeText(row?.declaration_no),
    declaration_no_raw: normalizeText(row?.declaration_no_raw),
    so_tk_full: normalizeText(row?.declaration_no_raw) || normalizeText(row?.declaration_no),
    branch_code: branch,
    branch,
    nhanh: branch,
    declared_at: declaredAt,
    date: declaredAt,
    tax_code: normalizeText(row?.tax_code),
    mst: normalizeText(row?.tax_code),
    company_name: companyName,
    cong_ty: companyName,
    customs_type_code: normalizeText(row?.customs_type_code),
    ma_loai_hinh: normalizeText(row?.customs_type_code),
    loai_hinh: normalizeText(row?.customs_type_code),
    item_count: toFiniteNumber(row?.item_count),
    num_items: toFiniteNumber(row?.item_count),
    muc_hang: toFiniteNumber(row?.item_count),
    license_count: toFiniteNumber(row?.license_count),
    licenses: toFiniteNumber(row?.license_count),
    so_luong_gp: toFiniteNumber(row?.license_count),
    staff_name_snapshot: normalizeText(row?.staff_name_snapshot),
    nhan_vien: normalizeText(row?.staff_name_snapshot),
    team_name_snapshot: normalizeText(row?.team_name_snapshot),
    team: normalizeText(row?.team_name_snapshot),
    agency_text: agencyText,
    ...(row.payer_state ? { payerState: row.payer_state,
      ...(row.payer_tax_code && { payerTaxCode: row.payer_tax_code }),
      ...(row.payer_state === 'pending' && Array.isArray(row.payer_candidates) && {
        payerCandidates: row.payer_candidates.map(({ name, taxCode }) => ({ name, taxCode })),
        allowDirect: row.allow_direct === true,
      }),
      payerSuggestion: row.payer_state === 'pending' ? row.payer_suggestion ?? '' : '' } : {}),
    agency: agencyText,
    dai_ly: agencyText,
    is_export: toBoolean(row?.is_export),
    isExport: toBoolean(row?.is_export),
    co_line_count: coLineCount,
    has_co: coLineCount > 0,
    reviewed: toBoolean(row?.reviewed),
    reviewed_at: normalizeText(row?.reviewed_at),
    reviewed_by: normalizeText(row?.reviewed_by),
    licenseCodes: normalizeStringArray(row?.license_codes),
    licenseSourceCodes: normalizeStringArray(row?.license_source_codes),
    licenseExcludedCodes: normalizeStringArray(row?.license_excluded_codes),
    licenseRuleStamp,
    ...(licenseRuleStamp === 'manual' && { licenseManualCount: toFiniteNumber(row?.license_count) }),
    licenseReconciledAt: normalizeText(row?.license_reconciled_at),
    licenseReconciled: licenseRuleStamp.length > 0,
    customs_office_code: normalizeText(row?.customs_office_code),
    ma_hq: normalizeText(row?.customs_office_code),
    customs_office_name: normalizeText(row?.customs_office_name),
    ten_hq: normalizeText(row?.customs_office_name),
    customs_channel: normalizeText(row?.customs_channel),
  };
}

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function toFiniteNumber(value: unknown): number {
  const normalized = Number(value);
  return Number.isFinite(normalized) ? normalized : 0;
}

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
      .filter(Boolean);
  }

  if (typeof value !== 'string' || !value.trim()) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed
          .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
          .filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

function toBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value !== 0;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1' || normalized === 't';
  }

  return false;
}
