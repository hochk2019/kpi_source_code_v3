import type { Pool } from 'pg';

import type {
  MstOverviewInputs,
  OverviewDeclarationStatsRow,
  OverviewLastEventRow,
  OverviewPeriodRow,
} from './mstOverview.js';

type PoolLike = Pick<Pool, 'query'>;

// Bộ đọc dữ liệu đầu vào cho GET /overview (design 4.4): số câu query CỐ ĐỊNH — một câu giai đoạn,
// một câu thống kê tờ khai, một câu sự kiện mới nhất, một câu gom đại lý theo binding, hai câu đếm.
// Tuyệt đối không query theo từng MST. Khác bộ đọc tương thích SQLite, đường này chỉ tồn tại ở
// PostgreSQL nên không có gì để dự phòng: lỗi query thì ghi log rồi ném lại (trả rỗng sẽ báo số liệu sai).

// Phép chiếu của MST_ROW_PROJECTION_SQL cộng thêm origin/created_at (migration 016) và LEFT JOIN
// binding đại lý HQ — viết riêng ở đây, không sửa projection gốc của đường đọc/ghi hiện có.
const READ_OVERVIEW_PERIODS_SQL =
  'SELECT ma.id AS id, ma.tax_code AS mst, ma.company_name AS company, ' +
  "COALESCE(NULLIF(im.full_name, ''), ma.person_import_name, '') AS person_import, " +
  "COALESCE(NULLIF(em.full_name, ''), ma.person_export_name, '') AS person_export, " +
  "COALESCE(NULLIF(t.name, ''), ma.team_name, '') AS team, " +
  "COALESCE(lower(ma.valid_during)::text, '') AS effective_from, " +
  "CASE WHEN upper_inf(ma.valid_during) THEN '' ELSE COALESCE((upper(ma.valid_during) - 1)::text, '') END AS effective_to, " +
  "COALESCE(ma.status, '') AS status, " +
  'ma.origin AS origin, ma.created_at::text AS created_at, ' +
  'b.id::text AS agency_binding_id, ' +
  "COALESCE(b.company_name, '') AS agency_company " +
  'FROM mst_assignments ma ' +
  'LEFT JOIN team_members im ON im.id = ma.import_member_id ' +
  'LEFT JOIN team_members em ON em.id = ma.export_member_id ' +
  'LEFT JOIN teams t ON t.id = ma.team_id ' +
  'LEFT JOIN tax_code_agency_bindings b ON b.tax_code = ma.tax_code';

const READ_DECLARATION_STATS_SQL =
  'SELECT d.tax_code AS mst, count(*)::int AS total, ' +
  "count(*) FILTER (WHERE COALESCE(d.staff_name_snapshot, '') = '')::int AS unassigned, " +
  'min(d.declared_at)::text AS first_date, max(d.declared_at)::text AS last_date ' +
  'FROM declarations d ' +
  "WHERE d.deleted_at IS NULL AND d.tax_code <> '' " +
  'GROUP BY d.tax_code';

// occurred_at để nguyên kiểu timestamptz (driver trả Date) rồi chuẩn hóa ISO trong ánh xạ — cùng cách
// mapHistoryEventRow của postgresMstAssignmentAsyncReader; `::text` của PostgreSQL không phải dạng ISO.
const READ_LAST_EVENTS_SQL =
  'SELECT DISTINCT ON (tax_code) tax_code AS mst, occurred_at, actor_username ' +
  'FROM mst_assignment_events ' +
  'ORDER BY tax_code, occurred_at DESC, id DESC';

const READ_BINDING_AGENTS_SQL =
  'SELECT binding_id::text AS binding_id, agent_name ' +
  'FROM tax_code_agency_binding_agents ' +
  'WHERE binding_id = ANY($1::uuid[]) ' +
  'ORDER BY binding_id, agent_order ASC, agent_name ASC';

const COUNT_UNASSIGNED_DECLARATIONS_SQL =
  'SELECT count(*)::int AS count FROM declarations d ' +
  "WHERE d.deleted_at IS NULL AND COALESCE(d.staff_name_snapshot, '') = ''";

const COUNT_UNKNOWN_TAX_CODES_SQL =
  'SELECT count(DISTINCT d.tax_code)::int AS count FROM declarations d ' +
  "WHERE d.deleted_at IS NULL AND d.tax_code <> '' " +
  'AND NOT EXISTS (SELECT 1 FROM mst_assignments ma WHERE ma.tax_code = d.tax_code)';

type PeriodRow = {
  mst?: unknown;
  company?: unknown;
  person_import?: unknown;
  person_export?: unknown;
  team?: unknown;
  effective_from?: unknown;
  effective_to?: unknown;
  status?: unknown;
  origin?: unknown;
  created_at?: unknown;
  agency_binding_id?: unknown;
  agency_company?: unknown;
};

type StatsRow = {
  mst?: unknown;
  total?: unknown;
  unassigned?: unknown;
  first_date?: unknown;
  last_date?: unknown;
};

type EventRow = {
  mst?: unknown;
  occurred_at?: unknown;
  actor_username?: unknown;
};

type AgentRow = {
  binding_id?: unknown;
  agent_name?: unknown;
};

export class PostgresMstPeriodsReader {
  constructor(private readonly pool: PoolLike) {}

  async readOverviewInputs(): Promise<MstOverviewInputs> {
    try {
      const periodsResult = await this.pool.query<PeriodRow>(READ_OVERVIEW_PERIODS_SQL);
      const statsResult = await this.pool.query<StatsRow>(READ_DECLARATION_STATS_SQL);
      const eventsResult = await this.pool.query<EventRow>(READ_LAST_EVENTS_SQL);

      const rawPeriods = periodsResult.rows ?? [];
      // Một câu đọc gom đại lý cho mọi binding của trang (khử trùng binding id) — không query theo MST.
      const bindingIds = [
        ...new Set(rawPeriods.map((row) => normalizeText(row.agency_binding_id)).filter((id) => id !== '')),
      ];
      const agentsResult = await this.pool.query<AgentRow>(READ_BINDING_AGENTS_SQL, [bindingIds]);
      const agentsByBinding = groupAgentsByBinding(agentsResult.rows ?? []);

      const unassignedResult = await this.pool.query<{ count?: unknown }>(COUNT_UNASSIGNED_DECLARATIONS_SQL);
      const unknownResult = await this.pool.query<{ count?: unknown }>(COUNT_UNKNOWN_TAX_CODES_SQL);

      return {
        periods: rawPeriods.map((row) => mapPeriodRow(row, agentsByBinding)),
        declarationStats: (statsResult.rows ?? []).map(mapStatsRow),
        lastEvents: (eventsResult.rows ?? []).map(mapEventRow),
        unassignedDeclarations: toCount(unassignedResult.rows?.[0]?.count),
        unknownTaxCodes: toCount(unknownResult.rows?.[0]?.count),
      };
    } catch (error) {
      console.error('[mst-assignments] overview read failed', error instanceof Error ? error.message : error);
      throw error;
    }
  }
}

function groupAgentsByBinding(rows: readonly AgentRow[]): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const bindingId = normalizeText(row.binding_id);
    const agentName = normalizeText(row.agent_name);
    if (!bindingId || !agentName) continue;
    const list = grouped.get(bindingId) ?? [];
    list.push(agentName);
    grouped.set(bindingId, list);
  }
  return grouped;
}

// Binding theo tax_code nên mọi giai đoạn của cùng MST chia sẻ một agency; agents đã theo thứ tự binding.
function mapPeriodRow(row: PeriodRow, agentsByBinding: Map<string, string[]>): OverviewPeriodRow {
  const bindingId = normalizeText(row.agency_binding_id);
  return {
    mst: normalizeText(row.mst),
    company: normalizeText(row.company),
    person_import: normalizeText(row.person_import),
    person_export: normalizeText(row.person_export),
    team: normalizeText(row.team),
    effective_from: normalizeText(row.effective_from),
    effective_to: normalizeText(row.effective_to),
    status: normalizeText(row.status),
    origin: normalizeText(row.origin),
    created_at: normalizeText(row.created_at),
    agency: bindingId
      ? { agents: agentsByBinding.get(bindingId) ?? [], company: normalizeText(row.agency_company) }
      : null,
  };
}

function mapStatsRow(row: StatsRow): OverviewDeclarationStatsRow {
  return {
    mst: normalizeText(row.mst),
    total: toCount(row.total),
    unassigned: toCount(row.unassigned),
    first_date: normalizeNullableText(row.first_date),
    last_date: normalizeNullableText(row.last_date),
  };
}

function mapEventRow(row: EventRow): OverviewLastEventRow {
  return {
    mst: normalizeText(row.mst),
    occurred_at: normalizeTimestamp(row.occurred_at),
    actor_username: normalizeText(row.actor_username),
  };
}

function normalizeTimestamp(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  return normalizeText(value);
}

function toCount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeNullableText(value: unknown): string | null {
  const text = normalizeText(value);
  return text ? text : null;
}

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
