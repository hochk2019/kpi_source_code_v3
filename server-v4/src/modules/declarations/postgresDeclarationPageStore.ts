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
    }
  }

  return { text: `WHERE ${conditions.join(' AND ')}`, values };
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
  'license_reconciled_at, d.late_arrival_at::text AS late_arrival_at, d.created_at::text AS created_at, d.deleted_at::text AS deleted_at FROM declarations d',
).replace('WHERE d.deleted_at IS NULL', 'WHERE d.id = ANY($1::text[])');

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
  ): Promise<{ total: number; noStaff: number; noTeam: number; stale: number; late: number; unreviewed: number }>;
  readOptions(period: { from: string; to: string } | null): Promise<{ staff: string[]; teams: string[]; types: string[] }>;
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
        `SELECT count(*) AS total FROM declarations d ${where.text}`,
        where.values,
      );
      const total = asCount(countResult.rows?.[0]?.total);
      const maxPage = Math.max(1, Math.ceil(total / query.pageSize));
      const page = Math.min(Math.max(1, query.page), maxPage);
      const limitParam = where.values.length + 1;
      const offsetParam = where.values.length + 2;
      const idResult = await pool.query<{ id: unknown }>(
        `SELECT d.id::text AS id FROM declarations d ${where.text} ${buildOrderBy(query.sort)} ` +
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
      if (cut <= 0 || cut === text.length - 1) {
        return null;
      }
      const result = await pool.query<{ id: unknown }>(
        'SELECT d.id::text AS id FROM declarations d WHERE d.declaration_no = $1 AND d.branch_code = $2 ' +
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
          ordered.push({
            ...buildCanonicalDeclaration(row),
            late_arrival_at: text(audit.late_arrival_at),
            created_at: text(audit.created_at),
            deleted_at: text(audit.deleted_at),
          });
        }
      }
      return ordered;
    },

    async readStrip(period, ctx) {
      const conditions: string[] = ['d.deleted_at IS NULL'];
      const values: unknown[] = [];
      if (period) {
        values.push(period.from, period.to);
        conditions.push(`d.declared_at >= $1::date AND d.declared_at <= $2::date`);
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
        'count(*) FILTER (WHERE d.reviewed IS NOT TRUE) AS unreviewed ' +
        `FROM declarations d WHERE ${conditions.join(' AND ')}`;
      const result = await pool.query<Record<string, unknown>>(sql, values);
      const row = result.rows?.[0] ?? {};
      return {
        total: asCount(row.total),
        noStaff: asCount(row.nostaff),
        noTeam: asCount(row.noteam),
        stale: asCount(row.stale),
        late: asCount(row.late),
        unreviewed: asCount(row.unreviewed),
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
      return { staff, teams, types };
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
          `FROM declarations d ${where.text} ${buildOrderBy(query.sort)} LIMIT $${limitParam}`,
        [...where.values, KEYS_CAP],
      );
      if (!Array.isArray(result.rows)) {
        return [];
      }
      return result.rows.map((row) => `${String(row.declaration_no ?? '')}_${String(row.branch_code ?? '')}`);
    },
  };
}
