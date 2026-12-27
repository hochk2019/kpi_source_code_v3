import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { withPgTransaction, type PgTransactionClient, type PgTransactionPool } from '../../persistence/postgresTransaction.js';
import { lockMstRoles, readMstAgencyClients } from '../mst-roles/postgresMstRoleStore.js';
import type { AgencyCatalogWriteValues } from './agencyCatalog.js';
import { AgencyCommercialClientsError, type AgencyCatalogItem, type AgencyCatalogLabelMatch, type AgencyCatalogStore } from './agencyCatalogStore.js';
import type { AgencyOverviewFacts } from './agencyOverview.js';
import { normalizeAgentName } from './postgresHqAgenciesStore.js';

type CatalogRow = {
  id: unknown;
  tax_code: unknown;
  full_name: unknown;
  short_name: unknown;
  label: unknown;
  label_normalized: unknown;
  usage_count?: unknown;
  updated_at: unknown;
};

const USAGE_SUBQUERY =
  'LEFT JOIN (' +
  'SELECT agent_name_normalized, COUNT(DISTINCT binding_id)::int AS usage_count ' +
  'FROM tax_code_agency_binding_agents ' +
  'GROUP BY agent_name_normalized' +
  ') u ON u.agent_name_normalized = c.label_normalized';

const SELECT_CATALOG_SQL =
  'SELECT c.id::text AS id, c.tax_code, c.full_name, c.short_name, c.label, c.label_normalized, ' +
  'COALESCE(u.usage_count, 0)::int AS usage_count, c.updated_at ' +
  'FROM customs_agencies c ' +
  USAGE_SUBQUERY;

const INSERT_AGENCY_SQL =
  'INSERT INTO customs_agencies (tax_code, full_name, short_name, label, label_normalized, updated_by) ' +
  'VALUES ($1, $2, $3, $4, $5, $6) ' +
  'RETURNING id::text AS id';

const UPDATE_AGENCY_SQL =
  'UPDATE customs_agencies SET ' +
  'tax_code = $2, full_name = $3, short_name = $4, label = $5, label_normalized = $6, updated_by = $7 ' +
  'WHERE id = $1::uuid';

const DELETE_AGENCY_SQL =
  'DELETE FROM customs_agencies c ' +
  'WHERE c.id = $1::uuid AND NOT EXISTS (' +
  'SELECT 1 FROM tax_code_agency_binding_agents a ' +
  'WHERE a.agent_name_normalized = c.label_normalized' +
  ')';

const FIND_LABELS_SQL =
  'SELECT id::text AS id, label, label_normalized ' +
  'FROM customs_agencies ' +
  'WHERE label_normalized = ANY($1::text[])';

// Tổng quan Đại lý HQ (spec agency-machine-triage L1). $1 = hôm nay (yyyy-mm-dd), số tờ khai xét 400 ngày gần nhất.
const OVERVIEW_BINDINGS_SQL =
  'SELECT b.tax_code, b.company_name, array_agg(a.agent_name ORDER BY a.agent_order, a.id) AS agents ' +
  'FROM tax_code_agency_bindings b JOIN tax_code_agency_binding_agents a ON a.binding_id = b.id ' +
  'GROUP BY b.id, b.tax_code, b.company_name';
const OVERVIEW_STAFF_SQL =
  'SELECT DISTINCT ON (ma.tax_code) ma.tax_code, ' +
  "COALESCE(NULLIF(im.full_name, ''), ma.person_import_name, '') AS person_import_name, " +
  "COALESCE(NULLIF(em.full_name, ''), ma.person_export_name, '') AS person_export_name, " +
  'ma.company_name ' +
  'FROM mst_assignments ma ' +
  'LEFT JOIN team_members im ON im.id = ma.import_member_id ' +
  'LEFT JOIN team_members em ON em.id = ma.export_member_id ' +
  'WHERE (lower_inf(ma.valid_during) OR lower(ma.valid_during) <= $1::date) AND (upper_inf(ma.valid_during) OR upper(ma.valid_during) > $1::date) ' +
  'ORDER BY ma.tax_code, lower(ma.valid_during) DESC NULLS LAST';
const OVERVIEW_STATS_SQL =
  "SELECT tax_code, COALESCE(MAX(company_name), '') AS company, " +
  "COUNT(*) FILTER (WHERE declared_at >= date_trunc('month', $1::date))::int AS m0, " +
  "COUNT(*) FILTER (WHERE declared_at >= date_trunc('month', $1::date) - interval '1 month' AND declared_at < date_trunc('month', $1::date))::int AS m1, " +
  'COUNT(*) FILTER (WHERE declared_at >= $1::date - 90)::int AS d90, ' +
  "COALESCE(MAX(declared_at)::text, '') AS last_date, " +
  "COALESCE((array_agg(agency_text ORDER BY declared_at DESC) FILTER (WHERE agency_text <> '' AND declared_at >= $1::date - 90))[1], '') AS last_agency_text " +
  'FROM declarations WHERE deleted_at IS NULL AND declared_at >= $1::date - 400 GROUP BY tax_code';
const OVERVIEW_MACHINES_SQL =
  'SELECT o.official_pc AS pc, m.kind, d.agency_text, COUNT(DISTINCT d.id)::int AS declarations ' +
  'FROM declaration_operators o ' +
  'JOIN declarations d ON d.declaration_no = o.declaration_no AND d.deleted_at IS NULL ' +
  'JOIN ecus_machines m ON m.pc_name = o.official_pc ' +
  "WHERE o.official_pc <> '' AND m.kind IN ('external', 'pending') AND d.declared_at >= $1::date - 400 " +
  'GROUP BY 1, 2, 3';
// Bổ sung nhanh (L4): tạo đại lý chỉ có tên viết tắt, chưa có tên đầy đủ và MST (nhãn "Cần bổ sung").
const IN_USE_LABELS_SQL =
  'SELECT MIN(agent_name) AS label FROM tax_code_agency_binding_agents ' +
  "WHERE agent_name_normalized <> '' GROUP BY agent_name_normalized";
const SEED_LABELS_SQL =
  'INSERT INTO customs_agencies (short_name, label, label_normalized, updated_by) ' +
  'SELECT u.label, u.label, u.label_normalized, $3 FROM unnest($1::text[], $2::text[]) AS u(label, label_normalized) ' +
  'ON CONFLICT (label_normalized) DO NOTHING RETURNING id';

const text = (value: unknown) => (value === null || value === undefined ? '' : `${value}`);

export class PostgresAgencyCatalogStore implements AgencyCatalogStore {
  constructor(
    private readonly pool: PgTransactionPool,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listItems(): Promise<AgencyCatalogItem[]> {
    const result = await this.pool.query<CatalogRow>(`${SELECT_CATALOG_SQL} ORDER BY c.label ASC, c.id ASC`);
    return result.rows.map(mapCatalogRow);
  }

  async getItemById(id: string): Promise<AgencyCatalogItem | null> {
    const result = await this.pool.query<CatalogRow>(`${SELECT_CATALOG_SQL} WHERE c.id = $1::uuid`, [id]);
    return result.rows[0] ? mapCatalogRow(result.rows[0]) : null;
  }

  async createItem(values: AgencyCatalogWriteValues, actorUsername: string): Promise<AgencyCatalogItem> {
    const labelNormalized = normalizeAgentName(values.label);
    const result = await this.pool.query<{ id: unknown }>(INSERT_AGENCY_SQL, [
      values.taxCode,
      values.fullName,
      values.shortName,
      values.label,
      labelNormalized,
      actorUsername,
    ]);
    const id = `${result.rows[0]?.id ?? ''}`;
    const item = await this.getItemById(id);
    if (!item) throw new Error('customs agency insert did not return a readable row');
    return item;
  }

  async updateItem(
    id: string,
    values: AgencyCatalogWriteValues,
    actorUsername: string,
  ): Promise<AgencyCatalogItem | null> {
    return withPgTransaction(this.pool, async client => {
      await lockMstRoles(client);
      await this.guardCommercialClients(client, id, values.taxCode);
      const result = await client.query(UPDATE_AGENCY_SQL, [
        id,
        values.taxCode,
        values.fullName,
        values.shortName,
        values.label,
        normalizeAgentName(values.label),
        actorUsername,
      ]);
      if ((result.rowCount ?? 0) === 0) return null;
      const updated = await client.query<CatalogRow>(`${SELECT_CATALOG_SQL} WHERE c.id = $1::uuid`, [id]);
      return updated.rows[0] ? mapCatalogRow(updated.rows[0]) : null;
    });
  }

  async deleteItem(id: string): Promise<boolean> {
    return withPgTransaction(this.pool, async client => {
      await lockMstRoles(client);
      await this.guardCommercialClients(client, id);
      const result = await client.query(DELETE_AGENCY_SQL, [id]);
      return (result.rowCount ?? 0) > 0;
    });
  }

  private async guardCommercialClients(client: PgTransactionClient, id: string, nextTaxCode?: string): Promise<void> {
    const current = await client.query<{ tax_code: string }>(
      'SELECT tax_code FROM customs_agencies WHERE id = $1::uuid FOR UPDATE', [id],
    );
    const taxCode = current.rows[0]?.tax_code;
    if (!taxCode || taxCode === nextTaxCode) return;
    const clients = await readMstAgencyClients(client, taxCode, vietnamYmd(this.now()), null);
    if (clients.length) throw new AgencyCommercialClientsError(taxCode, clients);
  }

  async findByNormalizedLabels(labels: readonly string[]): Promise<AgencyCatalogLabelMatch[]> {
    if (labels.length === 0) return [];
    const result = await this.pool.query<{ id: unknown; label: unknown; label_normalized: unknown }>(FIND_LABELS_SQL, [
      labels.slice(),
    ]);
    return result.rows.map((row) => ({
      id: `${row.id ?? ''}`,
      label: `${row.label ?? ''}`,
      labelNormalized: `${row.label_normalized ?? ''}`,
    }));
  }

  async readOverviewFacts(today: string): Promise<Omit<AgencyOverviewFacts, 'catalog'>> {
    const [bindings, staff, stats, machines] = await Promise.all([
      this.pool.query(OVERVIEW_BINDINGS_SQL),
      this.pool.query(OVERVIEW_STAFF_SQL, [today]),
      this.pool.query(OVERVIEW_STATS_SQL, [today]),
      this.pool.query(OVERVIEW_MACHINES_SQL, [today]),
    ]);
    return {
      bindings: bindings.rows.map((row) => ({
        taxCode: text(row.tax_code),
        company: text(row.company_name),
        agents: (Array.isArray(row.agents) ? row.agents : []).map(text).filter(Boolean),
      })),
      staff: staff.rows.map((row) => ({
        taxCode: text(row.tax_code),
        personImport: text(row.person_import_name),
        personExport: text(row.person_export_name),
        company: text(row.company_name),
      })),
      stats: stats.rows.map((row) => ({
        taxCode: text(row.tax_code),
        company: text(row.company),
        m0: Number(row.m0) || 0,
        m1: Number(row.m1) || 0,
        d90: Number(row.d90) || 0,
        lastDate: text(row.last_date),
        lastAgencyText: text(row.last_agency_text),
      })),
      machines: machines.rows.map((row) => ({
        pc: text(row.pc),
        kind: text(row.kind),
        agencyText: text(row.agency_text),
        declarations: Number(row.declarations) || 0,
      })),
    };
  }

  async seedLabels(labels: readonly string[] | null, actorUsername: string): Promise<number> {
    const source = labels ?? (await this.pool.query(IN_USE_LABELS_SQL)).rows.map((row) => text(row.label));
    const unique = new Map<string, string>();
    for (const label of source) {
      const clean = label.trim();
      const key = normalizeAgentName(clean);
      if (key && !unique.has(key)) unique.set(key, clean);
    }
    if (unique.size === 0) return 0;
    const result = await this.pool.query(SEED_LABELS_SQL, [[...unique.values()], [...unique.keys()], actorUsername]);
    return result.rowCount ?? 0;
  }
}

function mapCatalogRow(row: CatalogRow): AgencyCatalogItem {
  const taxCode = `${row.tax_code ?? ''}`;
  const fullName = `${row.full_name ?? ''}`;
  const updatedAt = row.updated_at instanceof Date ? row.updated_at.toISOString() : `${row.updated_at ?? ''}`;
  return {
    id: `${row.id ?? ''}`,
    taxCode,
    fullName,
    shortName: `${row.short_name ?? ''}`,
    label: `${row.label ?? ''}`,
    labelNormalized: `${row.label_normalized ?? ''}`,
    usageCount: Number(row.usage_count ?? 0),
    needsReview: !taxCode || !fullName,
    updatedAt,
  };
}
