import type { Pool } from 'pg';

import type { DetailDeclarationRow, DetailPeriodRow } from './mstDetail.js';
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
export const CURRENT_MST_ROLES_SQL = `
  SELECT DISTINCT ON (tax_code) tax_code, role, agency_name, agency_tax_code, additional_agencies, allow_direct,
    (handles_services AND NOT opens_declarations) AS service_only
  FROM mst_commercial_roles WHERE effective_from <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
  ORDER BY tax_code, effective_from DESC, revision DESC`;

const READ_OVERVIEW_PERIODS_SQL =
  'SELECT ma.id AS id, COALESCE(ma.tax_code, r.tax_code) AS mst, r.service_only, ' +
  'COALESCE(ma.company_name, sc.name, ca.label) AS company, pn.full_name AS display_company, ' +
  'COALESCE(pn.short_name, ca.short_name) AS short_name, ' +
  "COALESCE(NULLIF(im.full_name, ''), ma.person_import_name, '') AS person_import, " +
  "COALESCE(NULLIF(em.full_name, ''), ma.person_export_name, '') AS person_export, " +
  "COALESCE(NULLIF(t.name, ''), ma.team_name, '') AS team, " +
  "COALESCE(lower(ma.valid_during)::text, '') AS effective_from, " +
  "CASE WHEN upper_inf(ma.valid_during) THEN '' ELSE COALESCE((upper(ma.valid_during) - 1)::text, '') END AS effective_to, " +
  "COALESCE(ma.status, '') AS status, " +
  'ma.origin AS origin, ma.created_at::text AS created_at, ' +
  'b.id::text AS agency_binding_id, ' +
  'r.payer_names, ' +
  "COALESCE(b.company_name, '') AS agency_company " +
  'FROM mst_assignments ma ' +
  'LEFT JOIN team_members im ON im.id = ma.import_member_id ' +
  'LEFT JOIN team_members em ON em.id = ma.export_member_id ' +
  'LEFT JOIN teams t ON t.id = ma.team_id ' +
  'LEFT JOIN tax_code_agency_bindings b ON b.tax_code = ma.tax_code ' +
  `FULL JOIN (
     SELECT tax_code, service_only,
       CASE WHEN role = 'via_agency' THEN ARRAY[COALESCE((SELECT COALESCE(NULLIF(short_name,''),full_name)
         FROM partner_names WHERE tax_code=current_roles.agency_tax_code),agency_name)] ||
         ARRAY(SELECT COALESCE(NULLIF(n.short_name,''),n.full_name,p->>'name') FROM jsonb_array_elements(additional_agencies) p
           LEFT JOIN partner_names n ON n.tax_code=p->>'taxCode') ||
         CASE WHEN allow_direct THEN ARRAY['Trực tiếp'] ELSE ARRAY[]::text[] END
       WHEN role = 'direct' THEN ARRAY['Trực tiếp']
       ELSE ARRAY['Đại lý thuê Golden'] END AS payer_names
     FROM (${CURRENT_MST_ROLES_SQL}) current_roles
   ) r ON r.tax_code = ma.tax_code
   LEFT JOIN partner_names pn ON pn.tax_code=COALESCE(ma.tax_code,r.tax_code)
   LEFT JOIN service_customers sc ON ma.id IS NULL AND sc.tax_code = r.tax_code
   LEFT JOIN customs_agencies ca ON ca.tax_code = COALESCE(ma.tax_code,r.tax_code)
   WHERE (ma.id IS NOT NULL OR sc.tax_code IS NOT NULL OR ca.id IS NOT NULL)`;

// Chi tiết một MST dùng đúng projection mở rộng của overview để agency đi cùng từng giai đoạn.
const READ_PERIODS_FOR_TAX_CODE_SQL =
  `${READ_OVERVIEW_PERIODS_SQL} ` +
  'AND COALESCE(ma.tax_code, r.tax_code) = $1 ' +
  'ORDER BY lower(ma.valid_during) ASC NULLS FIRST, upper(ma.valid_during) ASC NULLS LAST';

// Tờ khai của một MST đọc một lần rồi đếm trong JavaScript (design 4.5). Tên cột thật:
// agency_text và company_name của bảng declarations (migration 005).
const READ_DECLARATIONS_FOR_TAX_CODE_SQL =
  'SELECT declared_at::text AS declared_at, is_export, ' +
  "COALESCE(staff_name_snapshot, '') AS staff, " +
  "COALESCE(agency_text, '') AS agency, " +
  "COALESCE(company_name, '') AS company " +
  'FROM declarations ' +
  'WHERE deleted_at IS NULL AND tax_code = $1';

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

// Hồ sơ chỉ dịch vụ đã có trong danh sách. Không tự tạo giai đoạn trống khi quét hoặc nhập tờ.
export const SERVICE_PROFILES_SQL = `
  SELECT r.tax_code FROM (${CURRENT_MST_ROLES_SQL}) r
  WHERE r.service_only AND (
    EXISTS (SELECT 1 FROM service_customers s WHERE s.tax_code = r.tax_code)
    OR EXISTS (SELECT 1 FROM customs_agencies a WHERE a.tax_code = r.tax_code)
  )`;

const UNREGISTERED_MST_SQL =
  'AND NOT EXISTS (SELECT 1 FROM mst_assignments ma WHERE ma.tax_code = d.tax_code) ' +
  `AND d.tax_code NOT IN (${SERVICE_PROFILES_SQL}) `;

const COUNT_UNKNOWN_TAX_CODES_SQL =
  'SELECT count(DISTINCT d.tax_code)::int AS count FROM declarations d ' +
  "WHERE d.deleted_at IS NULL AND d.tax_code <> '' " +
  UNREGISTERED_MST_SQL;

// DISTINCT ON picks the company of the newest declaration for each tax code that has no assignment period.
const READ_DISCOVERED_TAX_CODES_SQL =
  "SELECT DISTINCT ON (d.tax_code) d.tax_code AS mst, COALESCE(d.company_name, '') AS company " +
  'FROM declarations d ' +
  "WHERE d.deleted_at IS NULL AND d.tax_code <> '' " +
  UNREGISTERED_MST_SQL +
  'ORDER BY d.tax_code, d.declared_at DESC NULLS LAST, d.id DESC';

type PeriodRow = {
  id?: unknown;
  service_only?: boolean;
  mst?: unknown;
  company?: unknown;
  display_company?: unknown;
  short_name?: unknown;
  person_import?: unknown;
  person_export?: unknown;
  team?: unknown;
  effective_from?: unknown;
  effective_to?: unknown;
  status?: unknown;
  origin?: unknown;
  created_at?: unknown;
  agency_binding_id?: unknown;
  payer_names?: string[];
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

type DeclarationRow = {
  declared_at?: unknown;
  is_export?: unknown;
  staff?: unknown;
  agency?: unknown;
  company?: unknown;
};

type DiscoveredTaxCodeRow = {
  mst?: unknown;
  company?: unknown;
};

export type MstDiscoveredTaxCodeCandidate = {
  mst: string;
  company: string;
};

export class PostgresMstPeriodsReader {
  constructor(private readonly pool: PoolLike) {}

  async readOverviewInputs(): Promise<MstOverviewInputs> {
    try {
      const periodsResult = await this.pool.query<PeriodRow>(READ_OVERVIEW_PERIODS_SQL);
      const statsResult = await this.pool.query<StatsRow>(READ_DECLARATION_STATS_SQL);
      const eventsResult = await this.pool.query<EventRow>(READ_LAST_EVENTS_SQL);
      const periods = await this.mapPeriodsWithAgencies(periodsResult.rows ?? []);
      const unassignedResult = await this.pool.query<{ count?: unknown }>(COUNT_UNASSIGNED_DECLARATIONS_SQL);
      const unknownResult = await this.pool.query<{ count?: unknown }>(COUNT_UNKNOWN_TAX_CODES_SQL);

      return {
        periods,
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

  async readPeriodsForTaxCode(mst: string): Promise<DetailPeriodRow[]> {
    return (await this.readProfileRowsForTaxCode(mst)).filter(row => !row.profileOnly);
  }

  async readProfileRowsForTaxCode(mst: string): Promise<DetailPeriodRow[]> {
    try {
      const periodsResult = await this.pool.query<PeriodRow>(READ_PERIODS_FOR_TAX_CODE_SQL, [mst]);
      return await this.mapPeriodsWithAgencies(periodsResult.rows ?? []);
    } catch (error) {
      console.error('[mst-assignments] detail periods read failed', error instanceof Error ? error.message : error);
      throw error;
    }
  }

  async readDeclarationsForTaxCode(mst: string): Promise<DetailDeclarationRow[]> {
    try {
      const result = await this.pool.query<DeclarationRow>(READ_DECLARATIONS_FOR_TAX_CODE_SQL, [mst]);
      return (result.rows ?? []).map(mapDeclarationRow);
    } catch (error) {
      console.error('[mst-assignments] detail declarations read failed', error instanceof Error ? error.message : error);
      throw error;
    }
  }

  async readDiscoveredTaxCodes(): Promise<MstDiscoveredTaxCodeCandidate[]> {
    try {
      const result = await this.pool.query<DiscoveredTaxCodeRow>(READ_DISCOVERED_TAX_CODES_SQL);
      return (result.rows ?? []).map((row) => ({ mst: normalizeText(row.mst), company: normalizeText(row.company) }));
    } catch (error) {
      console.error('[mst-assignments] discovered tax codes read failed', error instanceof Error ? error.message : error);
      throw error;
    }
  }

  private async mapPeriodsWithAgencies(rawPeriods: readonly PeriodRow[]): Promise<OverviewPeriodRow[]> {
    // Một câu đọc gom đại lý cho mọi binding của tập kết quả (khử trùng binding id) — không query theo MST.
    const bindingIds = [
      ...new Set(rawPeriods.map((row) => normalizeText(row.agency_binding_id)).filter((id) => id !== '')),
    ];
    const agentsResult = await this.pool.query<AgentRow>(READ_BINDING_AGENTS_SQL, [bindingIds]);
    const agentsByBinding = groupAgentsByBinding(agentsResult.rows ?? []);
    return rawPeriods.map((row) => mapPeriodRow(row, agentsByBinding));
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
    ...(row.service_only === true ? { serviceOnly: true } : {}),
    ...(row.id === null ? { profileOnly: true } : {}),
    mst: normalizeText(row.mst),
    company: normalizeText(row.company),
    ...(row.display_company ? { displayCompany: normalizeText(row.display_company) } : {}),
    ...(row.short_name ? { shortName: normalizeText(row.short_name) } : {}),
    person_import: normalizeText(row.person_import),
    person_export: normalizeText(row.person_export),
    team: normalizeText(row.team),
    effective_from: normalizeText(row.effective_from),
    effective_to: normalizeText(row.effective_to),
    status: normalizeText(row.status),
    origin: normalizeText(row.origin),
    created_at: normalizeText(row.created_at),
    ...(row.payer_names?.length ? { payerNames: row.payer_names } : {}),
    agency: bindingId
      ? { agents: agentsByBinding.get(bindingId) ?? [], company: normalizeText(row.agency_company) }
      : null,
  };
}

function mapDeclarationRow(row: DeclarationRow): DetailDeclarationRow {
  return {
    declared_at: normalizeText(row.declared_at),
    is_export: toBoolean(row.is_export),
    staff: normalizeText(row.staff),
    agency: normalizeText(row.agency),
    company: normalizeText(row.company),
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

function toBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1' || normalized === 't';
  }
  return false;
}

function normalizeNullableText(value: unknown): string | null {
  const text = normalizeText(value);
  return text ? text : null;
}

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
