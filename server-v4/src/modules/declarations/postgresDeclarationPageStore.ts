/**
 * postgresDeclarationPageStore: ban PostgreSQL cua bo loc trang danh sach to khai
 * (spec declarations-page-upgrade, design 3.2 va 3.3). Moi gia tri nguoi dung go di vao
 * cau lenh bang tham so; tuyet doi khong noi chuoi.
 */
import type { Pool } from 'pg';

import { escapeLike, type PageQueryContext, type ParsedPageQuery } from './declarationPageQuery.js';
import {
  buildCanonicalDeclaration,
  READ_CANONICAL_DECLARATION_ROWS_SQL,
  type CanonicalDeclarationRow,
} from './postgresDeclarationAsyncReader.js';

type PoolLike = Pick<Pool, 'query'>;

const KEYS_CAP = 500;

type BuiltWhere = {
  text: string;
  values: unknown[];
};

// Dieu kien "stale" theo dung design 3.2: $stamp la dau quy tac dang ap dung, $apply la ngay
// ap dung (hoac ''). Ca hai deu la tham so.
function staleCondition(stampParam: number, applyParam: number): string {
  return (
    '(EXISTS (SELECT 1 FROM declaration_license_codes c WHERE c.declaration_id = d.id AND c.code <> \'\') ' +
    'AND COALESCE(d.license_rule_stamp, \'\') <> \'manual\' ' +
    `AND COALESCE(d.license_rule_stamp, '') <> $${stampParam} ` +
    'AND NOT (COALESCE(d.license_rule_stamp, \'\') <> \'\' ' +
    `AND (d.reviewed OR ($${applyParam} <> '' AND d.declared_at < NULLIF($${applyParam}, '')::date))))`
  );
}

function emptyWhenBlank(column: string): string {
  return `(${column} IS NULL OR ${column} = '')`;
}

/**
 * Xay menh de WHERE dung chung cho dem so dong va lay id trang. Tra ve text bat dau bang
 * "WHERE " cung mang gia tri theo dung thu tu tham so.
 */
function buildPageWhere(query: ParsedPageQuery, ctx: PageQueryContext): BuiltWhere {
  const conditions: string[] = [];
  const values: unknown[] = [];
  const push = (value: unknown): number => {
    values.push(value);
    return values.length;
  };

  conditions.push(query.deleted ? 'd.deleted_at IS NOT NULL' : 'd.deleted_at IS NULL');

  if (query.period && !query.periodIgnored) {
    const fromParam = push(query.period.from);
    const toParam = push(query.period.to);
    conditions.push(`d.declared_at >= $${fromParam}::date AND d.declared_at <= $${toParam}::date`);
  }

  if (query.q) {
    const qParam = push(escapeLike(query.q));
    if (/^\d+$/.test(query.q)) {
      conditions.push(
        `(d.declaration_no LIKE $${qParam} || '%' ESCAPE '\\' ` +
          `OR d.declaration_no_raw LIKE $${qParam} || '%' ESCAPE '\\' ` +
          `OR d.tax_code LIKE $${qParam} || '%' ESCAPE '\\')`,
      );
    } else {
      conditions.push(
        `(d.declaration_no ILIKE '%' || $${qParam} || '%' ESCAPE '\\' ` +
          `OR d.declaration_no_raw ILIKE '%' || $${qParam} || '%' ESCAPE '\\' ` +
          `OR d.tax_code ILIKE '%' || $${qParam} || '%' ESCAPE '\\' ` +
          `OR d.company_name ILIKE '%' || $${qParam} || '%' ESCAPE '\\' ` +
          `OR d.staff_name_snapshot ILIKE '%' || $${qParam} || '%' ESCAPE '\\')`,
      );
    }
  }

  if (query.staff) {
    if (query.staff === '__none__') {
      conditions.push(emptyWhenBlank('d.staff_name_snapshot'));
    } else {
      conditions.push(`d.staff_name_snapshot = $${push(query.staff)}`);
    }
  }
  if (query.team) {
    if (query.team === '__none__') {
      conditions.push(emptyWhenBlank('d.team_name_snapshot'));
    } else {
      conditions.push(`d.team_name_snapshot = $${push(query.team)}`);
    }
  }
  if (query.type) {
    conditions.push(`UPPER(d.customs_type_code) = $${push(query.type)}`);
  }
  if (query.hq) {
    if (query.hq === '__none__') {
      conditions.push(emptyWhenBlank('d.customs_office_code'));
    } else {
      conditions.push(`UPPER(d.customs_office_code) = $${push(query.hq)}`);
    }
  }
  if (query.kind === 'export') {
    conditions.push('d.is_export IS TRUE');
  } else if (query.kind === 'import') {
    conditions.push('d.is_export IS NOT TRUE');
  }

  for (const flag of query.flags) {
    if (flag === 'noStaff') {
      conditions.push(emptyWhenBlank('d.staff_name_snapshot'));
    } else if (flag === 'noTeam') {
      conditions.push(emptyWhenBlank('d.team_name_snapshot'));
    } else if (flag === 'stale') {
      const stampParam = push(ctx.activeStamp);
      const applyParam = push(ctx.activeApplyFrom);
      conditions.push(staleCondition(stampParam, applyParam));
    } else if (flag === 'late') {
      conditions.push('d.late_arrival_at IS NOT NULL');
    } else if (flag === 'reviewed') {
      conditions.push('d.reviewed IS TRUE');
    } else if (flag === 'unreviewed') {
      conditions.push('d.reviewed IS NOT TRUE');
    } else if (flag === 'co') {
      conditions.push('COALESCE(d.co_line_count, 0) > 0');
    } else if (flag === 'duplicate') {
      conditions.push(
        "d.declaration_no IN (SELECT declaration_no FROM declarations WHERE deleted_at IS NULL AND declaration_no <> '' GROUP BY declaration_no HAVING count(*) > 1)",
      );
    } else if (flag === 'mismatch') {
      conditions.push(`v.state = 'mismatch'`);
    } else if (flag === 'pendingMachine') {
      conditions.push(`v.state = 'pending_machine'`);
    }
  }

  return { text: `WHERE ${conditions.join(' AND ')}`, values };
}

// Join view mot-mot chi khi truy van dung toi cot cua no (co mismatch/pendingMachine); tranh
// tinh view cho moi dong o cac truy van thuong (design 5.5 + phep do A0).
function pageFromClause(query: ParsedPageQuery): string {
  return query.flags.includes('mismatch') || query.flags.includes('pendingMachine')
    ? 'declarations d LEFT JOIN declaration_operator_view v ON v.declaration_id = d.id'
    : 'declarations d';
}

// Thu tu sap xep: khoa chinh theo lua chon, tie-break luon ket thuc bang ngay giam dan,
// so to khai giam dan, nhanh giam dan (design 3.1).
function buildOrderBy(sort: string): string {
  const parts: string[] = [];
  const add = (expression: string) => {
    if (!parts.includes(expression)) {
      parts.push(expression);
    }
  };
  if (sort === 'date_asc') {
    add('d.declared_at ASC NULLS FIRST');
  } else if (sort === 'soTk_desc') {
    add('d.declaration_no DESC');
  } else if (sort === 'soTk_asc') {
    add('d.declaration_no ASC');
  } else if (sort === 'company_asc') {
    add("COALESCE(d.company_name, '') ASC");
  } else if (sort === 'company_desc') {
    add("COALESCE(d.company_name, '') DESC");
  } else if (sort === 'staff_asc') {
    add("COALESCE(d.staff_name_snapshot, '') ASC");
  } else if (sort === 'staff_desc') {
    add("COALESCE(d.staff_name_snapshot, '') DESC");
  } else if (sort === 'items_desc') {
    add('COALESCE(d.item_count, 0) DESC');
  } else if (sort === 'items_asc') {
    add('COALESCE(d.item_count, 0) ASC');
  } else {
    add('d.declared_at DESC NULLS LAST');
  }
  if (sort === 'date_asc') {
    add('d.declared_at DESC NULLS LAST');
  } else {
    add(sort === 'date_asc' ? 'd.declared_at ASC NULLS FIRST' : 'd.declared_at DESC NULLS LAST');
  }
  add('d.declaration_no DESC');
  add('d.branch_code DESC');
  return `ORDER BY ${parts.join(', ')}`;
}

// SQL dong canonical + cot late_arrival_at/created_at/deleted_at, loc theo id thay vi tinh trang xoa
// (design 3.3 muc 2: dong da xoa mem van doc duoc khi id cua no duoc yeu cau).
const READ_PAGE_ROWS_BY_IDS_SQL = READ_CANONICAL_DECLARATION_ROWS_SQL.replace(
  'license_reconciled_at FROM declarations d',
  'license_reconciled_at, d.late_arrival_at::text AS late_arrival_at, d.created_at::text AS created_at, d.deleted_at::text AS deleted_at, ' +
    `CASE WHEN d.payer_decision->>'state' = 'agency' THEN COALESCE(
      (SELECT NULLIF(trim(n.short_name), '') FROM partner_names n WHERE n.tax_code = d.payer_decision->>'payerTaxCode'),
      (SELECT NULLIF(trim(a.short_name), '') FROM customs_agencies a
        WHERE a.tax_code <> '' AND a.tax_code = d.payer_decision->>'payerTaxCode')
    ) END AS agency_display_name, ` +
    'v.state AS op_state, v.actual_staff AS op_actual_staff, v.transmit_pc AS op_transmit_pc, v.transmit_source AS op_transmit_source, ' +
    'f.declaration_no AS op_facts_no, f.official_pc AS op_official_pc, f.official_at AS op_official_at, ' +
    'f.provisional_pc AS op_provisional_pc, f.provisional_at AS op_provisional_at, ' +
    'f.draft_pc AS op_draft_pc, f.draft_fields AS op_draft_fields, f.is_import_xml AS op_is_import_xml, ' +
    "c.review_meta->>'source' AS op_review_source, c.review_meta->>'kind' AS op_review_kind, " +
    '(c.staff_after=d.staff_name_snapshot AND c.team_after=d.team_name_snapshot) AS op_review_current ' +
    'FROM declarations d',
)
  .replace(
    'WHERE d.deleted_at IS NULL',
    // Dieu kien ANY($1) du thua ve nghia nhung giup planner loc view truoc khi tinh (perf-read-speedup A1a).
    'LEFT JOIN declaration_operator_view v ON v.declaration_id = d.id AND v.declaration_id = ANY($1::text[]) ' +
      'LEFT JOIN declaration_operators f ON f.declaration_no = d.declaration_no ' +
      'LEFT JOIN declaration_operator_decisions c ON c.declaration_id=d.id AND c.review_meta IS NOT NULL ' +
      'WHERE d.id = ANY($1::text[])',
  )
  .replace(
    'd.license_reconciled_at ORDER BY',
    'd.license_reconciled_at, v.state, v.actual_staff, v.transmit_pc, v.transmit_source, ' +
      'f.declaration_no, f.official_pc, f.official_at, f.provisional_pc, f.provisional_at, ' +
      'f.draft_pc, f.draft_fields, f.is_import_xml, c.review_meta, c.staff_after, c.team_after ORDER BY',
  );

function asCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export type DeclarationPageStore = {
  readPageIds(query: ParsedPageQuery, ctx: PageQueryContext): Promise<{ ids: string[]; total: number; page: number }>;
  readRowsByIds(ids: string[]): Promise<Record<string, unknown>[]>;
  readStrip(
    period: { from: string; to: string } | null,
    ctx: PageQueryContext,
  ): Promise<{
    total: number;
    noStaff: number;
    noTeam: number;
    stale: number;
    late: number;
    unreviewed: number;
    mismatch: number;
    pendingMachine: number;
  }>;
  readOptions(period: { from: string; to: string } | null): Promise<{
    staff: string[];
    teams: string[];
    types: string[];
    offices: { code: string; name: string }[];
  }>;
  readDuplicateNumbers(numbers: string[]): Promise<string[]>;
  readKeys(query: ParsedPageQuery, ctx: PageQueryContext): Promise<string[]>;
  /** Id của tờ theo key `${so tk}_${nhánh}`, gồm cả tờ đã xoá mềm (design 4.2); null khi không có. */
  readIdByKey(key: string): Promise<string | null>;
};

export function createPostgresDeclarationPageStore(pool: PoolLike): DeclarationPageStore {
  return {
    async readPageIds(query, ctx) {
      const where = buildPageWhere(query, ctx);
      const countResult = await pool.query<{ total: unknown }>(
        `SELECT count(*) AS total FROM ${pageFromClause(query)} ${where.text}`,
        where.values,
      );
      const total = asCount(countResult.rows?.[0]?.total);
      const maxPage = Math.max(1, Math.ceil(total / query.pageSize));
      const page = Math.min(Math.max(1, query.page), maxPage);
      const limitParam = where.values.length + 1;
      const offsetParam = where.values.length + 2;
      const idResult = await pool.query<{ id: unknown }>(
        `SELECT d.id::text AS id FROM ${pageFromClause(query)} ${where.text} ${buildOrderBy(query.sort)} ` +
          `LIMIT $${limitParam} OFFSET $${offsetParam}`,
        [...where.values, query.pageSize, (page - 1) * query.pageSize],
      );
      const ids = Array.isArray(idResult.rows)
        ? idResult.rows.map((row) => String(row.id ?? '')).filter(Boolean)
        : [];
      return { ids, total, page };
    },

    async readIdByKey(key) {
      const text = String(key ?? '').trim();
      const cut = text.lastIndexOf('_');
      // Nhánh rỗng là hợp lệ: tờ thật có key dạng "10885325744_" (nhánh có thể là NULL trong DB).
      if (cut <= 0) {
        return null;
      }
      const result = await pool.query<{ id: unknown }>(
        "SELECT d.id::text AS id FROM declarations d WHERE d.declaration_no = $1 AND COALESCE(d.branch_code, '') = $2 " +
          'ORDER BY d.deleted_at DESC NULLS FIRST LIMIT 1',
        [text.slice(0, cut), text.slice(cut + 1)],
      );
      const id = result.rows?.[0]?.id;
      return id ? String(id) : null;
    },

    async readRowsByIds(ids) {
      if (!ids.length) {
        return [];
      }
      const result = await pool.query<CanonicalDeclarationRow>(READ_PAGE_ROWS_BY_IDS_SQL, [ids]);
      const rows = Array.isArray(result.rows) ? result.rows : [];
      const byId = new Map<string, CanonicalDeclarationRow>();
      for (const row of rows) {
        const id = typeof row?.declaration_id === 'string' ? row.declaration_id : String(row?.declaration_id ?? '');
        if (id) {
          byId.set(id, row);
        }
      }
      const ordered: Record<string, unknown>[] = [];
      for (const id of ids) {
        const row = byId.get(String(id));
        if (row) {
          const audit = row as CanonicalDeclarationRow & {
            late_arrival_at?: unknown;
            created_at?: unknown;
            deleted_at?: unknown;
          };
          const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
          const op = row as Record<string, unknown>;
          const draftFields = Number(op.op_draft_fields);
          ordered.push({
            ...buildCanonicalDeclaration(row),
            agencyDisplayName: text(op.agency_display_name),
            late_arrival_at: text(audit.late_arrival_at),
            created_at: text(audit.created_at),
            deleted_at: text(audit.deleted_at),
            operator: text(op.op_facts_no)
              ? {
                  state: text(op.op_state),
                  actualStaff: text(op.op_actual_staff),
                  transmitPc: text(op.op_transmit_pc),
                  transmitSource: text(op.op_transmit_source),
                  officialPc: text(op.op_official_pc),
                  officialAt: text(op.op_official_at),
                  provisionalPc: text(op.op_provisional_pc),
                  provisionalAt: text(op.op_provisional_at),
                  draftPc: text(op.op_draft_pc),
                  draftFields: Number.isFinite(draftFields) ? draftFields : 0,
                  isImportXml: op.op_is_import_xml === true,
                  ...(op.op_review_source ? { review: {
                    source: op.op_review_current === true ? text(op.op_review_source) : 'edited',
                    kind: text(op.op_review_kind),
                  } } : {}),
                }
              : null,
          });
        }
      }
      return ordered;
    },

    async readStrip(period, ctx) {
      const conditions: string[] = ['d.deleted_at IS NULL'];
      const values: unknown[] = [];
      let viewJoin = 'LEFT JOIN declaration_operator_view v ON v.declaration_id = d.id';
      if (period) {
        values.push(period.from, period.to);
        conditions.push(`d.declared_at >= $1::date AND d.declared_at <= $2::date`);
        // Cung tap id voi WHERE; dua vao join de planner khong tinh view cho toan bang (perf-read-speedup A1b).
        viewJoin +=
          ' AND v.declaration_id = ANY(ARRAY(SELECT dd.id FROM declarations dd ' +
          'WHERE dd.deleted_at IS NULL AND dd.declared_at >= $1::date AND dd.declared_at <= $2::date))';
      }
      const stampParam = values.length + 1;
      const applyParam = values.length + 2;
      values.push(ctx.activeStamp, ctx.activeApplyFrom);
      const stale = staleCondition(stampParam, applyParam);
      const sql =
        'SELECT count(*) AS total, ' +
        `count(*) FILTER (WHERE ${emptyWhenBlank('d.staff_name_snapshot')}) AS nostaff, ` +
        `count(*) FILTER (WHERE ${emptyWhenBlank('d.team_name_snapshot')}) AS noteam, ` +
        `count(*) FILTER (WHERE ${stale}) AS stale, ` +
        'count(*) FILTER (WHERE d.late_arrival_at IS NOT NULL) AS late, ' +
        'count(*) FILTER (WHERE d.reviewed IS NOT TRUE) AS unreviewed, ' +
        `count(*) FILTER (WHERE v.state = 'mismatch') AS mismatch, ` +
        `count(*) FILTER (WHERE v.state = 'pending_machine') AS pendingmachine ` +
        `FROM declarations d ${viewJoin} ` +
        `WHERE ${conditions.join(' AND ')}`;
      const result = await pool.query<Record<string, unknown>>(sql, values);
      const row = result.rows?.[0] ?? {};
      return {
        total: asCount(row.total),
        noStaff: asCount(row.nostaff),
        noTeam: asCount(row.noteam),
        stale: asCount(row.stale),
        late: asCount(row.late),
        unreviewed: asCount(row.unreviewed),
        mismatch: asCount(row.mismatch),
        pendingMachine: asCount(row.pendingmachine),
      };
    },

    async readOptions(period) {
      const values: unknown[] = [];
      let periodCondition = '';
      if (period) {
        values.push(period.from, period.to);
        periodCondition = ' AND d.declared_at >= $1::date AND d.declared_at <= $2::date';
      }
      const readDistinct = async (column: string): Promise<string[]> => {
        const result = await pool.query<{ v: unknown }>(
          `SELECT DISTINCT ${column} AS v FROM declarations d WHERE d.deleted_at IS NULL ` +
            `AND ${column} IS NOT NULL AND ${column} <> ''${periodCondition} ORDER BY 1`,
          values,
        );
        return Array.isArray(result.rows)
          ? result.rows.map((row) => (typeof row.v === 'string' ? row.v.trim() : '')).filter(Boolean)
          : [];
      };
      const staff = await readDistinct('d.staff_name_snapshot');
      const teams = await readDistinct('d.team_name_snapshot');
      const types = await readDistinct('d.customs_type_code');
      // spec hq-office-stats design 6: chi cuc cua period theo ma viet hoa (gop hoa/thuong);
      // ten hien thi tu danh muc, fallback ten goc tren to khai roi chinh ma.
      const officeResult = await pool.query<{ code: unknown; name: unknown }>(
        'SELECT UPPER(d.customs_office_code) AS code, ' +
          "COALESCE(NULLIF(MAX(c.display_name), ''), NULLIF(MAX(d.customs_office_name), ''), UPPER(d.customs_office_code)) AS name " +
          'FROM declarations d LEFT JOIN hq_office_catalog c ON c.ma_hq = UPPER(d.customs_office_code) ' +
          "WHERE d.deleted_at IS NULL AND d.customs_office_code IS NOT NULL AND d.customs_office_code <> ''" +
          `${periodCondition} GROUP BY UPPER(d.customs_office_code) ORDER BY 1`,
        values,
      );
      const offices = Array.isArray(officeResult.rows)
        ? officeResult.rows
            .map((row) => ({
              code: typeof row.code === 'string' ? row.code.trim() : '',
              name: typeof row.name === 'string' ? row.name.trim() : '',
            }))
            .filter((row) => row.code !== '')
            .map((row) => ({ code: row.code, name: row.name || row.code }))
        : [];
      return { staff, teams, types, offices };
    },

    async readDuplicateNumbers(numbers) {
      const wanted = [...new Set((Array.isArray(numbers) ? numbers : []).filter((entry) => /^\d{11}$/.test(entry)))];
      if (!wanted.length) {
        return [];
      }
      const result = await pool.query<{ declaration_no: unknown }>(
        'SELECT declaration_no FROM declarations d WHERE d.deleted_at IS NULL AND declaration_no = ANY($1::text[]) ' +
          'GROUP BY declaration_no HAVING count(*) > 1',
        [wanted],
      );
      return Array.isArray(result.rows)
        ? result.rows.map((row) => String(row.declaration_no ?? '')).filter(Boolean)
        : [];
    },

    async readKeys(query, ctx) {
      const where = buildPageWhere(query, ctx);
      const limitParam = where.values.length + 1;
      const result = await pool.query<{ declaration_no: unknown; branch_code: unknown }>(
        "SELECT COALESCE(d.declaration_no, '') AS declaration_no, COALESCE(d.branch_code, '') AS branch_code " +
          `FROM ${pageFromClause(query)} ${where.text} ${buildOrderBy(query.sort)} LIMIT $${limitParam}`,
        [...where.values, KEYS_CAP],
      );
      if (!Array.isArray(result.rows)) {
        return [];
      }
      return result.rows.map((row) => `${String(row.declaration_no ?? '')}_${String(row.branch_code ?? '')}`);
    },
  };
}
