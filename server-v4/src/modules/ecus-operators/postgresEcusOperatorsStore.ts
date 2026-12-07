import type { Pool } from 'pg';

type PoolLike = Pick<Pool, 'query'>;

export type OperatorFactsRow = {
  declarationNo: string;
  isImportXml: boolean;
  officialPc: string;
  officialAt: string;
  officialLocal: boolean;
  provisionalPc: string;
  provisionalAt: string;
  draftPc: string;
  draftFields: number;
  draftLastAt: string;
};

const UPSERT_FACTS_SQL =
  'INSERT INTO declaration_operators (declaration_no, is_import_xml, official_pc, official_at, official_local, ' +
  'provisional_pc, provisional_at, draft_pc, draft_fields, draft_last_at, fetched_at) ' +
  'SELECT u.declaration_no, u.is_import_xml, u.official_pc, u.official_at, u.official_local, ' +
  'u.provisional_pc, u.provisional_at, u.draft_pc, u.draft_fields, u.draft_last_at, $11::timestamptz ' +
  'FROM unnest($1::text[], $2::boolean[], $3::text[], $4::text[], $5::boolean[], $6::text[], $7::text[], $8::text[], $9::int[], $10::text[]) ' +
  'AS u(declaration_no, is_import_xml, official_pc, official_at, official_local, provisional_pc, provisional_at, draft_pc, draft_fields, draft_last_at) ' +
  'ON CONFLICT (declaration_no) DO UPDATE SET ' +
  'is_import_xml = EXCLUDED.is_import_xml, official_pc = EXCLUDED.official_pc, official_at = EXCLUDED.official_at, ' +
  'official_local = EXCLUDED.official_local, provisional_pc = EXCLUDED.provisional_pc, provisional_at = EXCLUDED.provisional_at, ' +
  'draft_pc = EXCLUDED.draft_pc, draft_fields = EXCLUDED.draft_fields, draft_last_at = EXCLUDED.draft_last_at, ' +
  'fetched_at = EXCLUDED.fetched_at';

const ENSURE_MACHINES_SQL =
  'INSERT INTO ecus_machines (pc_name, updated_by) ' +
  'SELECT u.pc_name, $2 ' +
  'FROM unnest($1::text[]) AS u(pc_name) ' +
  'ON CONFLICT (pc_name) DO NOTHING RETURNING pc_name';

export function createPostgresEcusOperatorsStore({ pool }: { pool: PoolLike }) {
  return {
    async upsertFacts(rows: OperatorFactsRow[], now: string): Promise<number> {
      if (!rows.length) {
        return 0;
      }
      const params = [
        rows.map((row) => row.declarationNo),
        rows.map((row) => row.isImportXml),
        rows.map((row) => row.officialPc),
        rows.map((row) => row.officialAt),
        rows.map((row) => row.officialLocal),
        rows.map((row) => row.provisionalPc),
        rows.map((row) => row.provisionalAt),
        rows.map((row) => row.draftPc),
        rows.map((row) => row.draftFields),
        rows.map((row) => row.draftLastAt),
        now,
      ];
      const result = await pool.query(UPSERT_FACTS_SQL, params);
      return typeof result?.rowCount === 'number' ? result.rowCount : rows.length;
    },

    async ensureMachines(pcNames: string[], actor: string, _now: string): Promise<string[]> {
      const unique = Array.from(new Set(pcNames.map((name) => `${name ?? ''}`.trim()).filter(Boolean)));
      if (!unique.length) {
        return [];
      }
      const result = await pool.query(ENSURE_MACHINES_SQL, [unique, actor]);
      return (result?.rows ?? []).map((row: { pc_name?: unknown }) => `${row?.pc_name ?? ''}`).filter(Boolean);
    },
  };
}

export type PostgresEcusOperatorsStore = ReturnType<typeof createPostgresEcusOperatorsStore>;
