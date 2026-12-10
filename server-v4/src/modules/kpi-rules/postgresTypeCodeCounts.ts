import type { Pool } from 'pg';

import type { TypeCodeCount, TypeCodeCountsSource } from './unknownTypeCodesService.js';

export const TYPE_CODE_COUNTS_SQL =
  "SELECT UPPER(TRIM(customs_type_code)) AS code, COALESCE(to_char(declared_at, 'YYYY-MM-DD'), '') AS ymd, " +
  'COUNT(*)::int AS count FROM declarations ' +
  "WHERE deleted_at IS NULL AND COALESCE(TRIM(customs_type_code), '') <> '' " +
  'GROUP BY 1, 2';

export class PostgresTypeCodeCounts implements TypeCodeCountsSource {
  constructor(private readonly pool: Pool) {}

  async readTypeCodeCounts(): Promise<TypeCodeCount[]> {
    const result = await this.pool.query(TYPE_CODE_COUNTS_SQL);
    return result.rows.map((row: Record<string, unknown>) => ({
      code: String(row.code ?? ''),
      ymd: String(row.ymd ?? ''),
      count: Number(row.count) || 0,
    }));
  }
}
