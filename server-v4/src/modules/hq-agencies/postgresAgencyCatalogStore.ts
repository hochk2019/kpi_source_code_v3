import type { Pool } from 'pg';

import type { AgencyCatalogWriteValues } from './agencyCatalog.js';
import type { AgencyCatalogItem, AgencyCatalogLabelMatch, AgencyCatalogStore } from './agencyCatalogStore.js';
import { normalizeAgentName } from './postgresHqAgenciesStore.js';

type PoolLike = Pick<Pool, 'query'>;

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

export class PostgresAgencyCatalogStore implements AgencyCatalogStore {
  constructor(private readonly pool: PoolLike) {}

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
    const result = await this.pool.query(UPDATE_AGENCY_SQL, [
      id,
      values.taxCode,
      values.fullName,
      values.shortName,
      values.label,
      normalizeAgentName(values.label),
      actorUsername,
    ]);
    if ((result.rowCount ?? 0) === 0) return null;
    return this.getItemById(id);
  }

  async deleteItem(id: string): Promise<boolean> {
    const result = await this.pool.query(DELETE_AGENCY_SQL, [id]);
    return (result.rowCount ?? 0) > 0;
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
