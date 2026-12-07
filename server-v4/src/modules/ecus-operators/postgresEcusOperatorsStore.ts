import type { Pool } from 'pg';

import { withPgTransaction } from '../../persistence/postgresTransaction.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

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

export type MachineRow = { pcName: string; kind: string; note: string };
export type OwnerRow = { id: string; pcName: string; staffName: string; effectiveFrom: string; effectiveTo: string };
export type MachineStat = {
  pc: string;
  declarations: number;
  lastTransmitAt: string;
  xmlOnly: boolean;
  distinctTaxCodes: number;
};
export type ReplaceMachineInput = {
  pcName: string;
  kind: string;
  note: string;
  owners: Array<{ staffName: string; effectiveFrom: string; effectiveTo: string }>;
  actor: string;
  now: string;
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

// Design 5.1: may truyen = may khai chinh thuc, hoac may khai tam khi chua khai chinh thuc.
const TRANSMIT_PC_SQL = "CASE WHEN o.official_pc <> '' THEN o.official_pc ELSE o.provisional_pc END";
const TRANSMIT_AT_SQL = "CASE WHEN o.official_pc <> '' THEN o.official_at ELSE o.provisional_at END";

const READ_MACHINES_SQL = 'SELECT pc_name, kind, note FROM ecus_machines ORDER BY pc_name';
const READ_OWNERS_SQL =
  "SELECT id::text AS id, pc_name, staff_name, COALESCE(to_char(effective_from, 'YYYY-MM-DD'), '') AS effective_from, " +
  "COALESCE(to_char(effective_to, 'YYYY-MM-DD'), '') AS effective_to " +
  'FROM ecus_machine_owners ORDER BY pc_name, effective_from NULLS FIRST, id';
const READ_MACHINE_STATS_SQL =
  'SELECT ' + TRANSMIT_PC_SQL + ' AS pc, count(DISTINCT d.id)::int AS declarations, ' +
  "COALESCE(max(" + TRANSMIT_AT_SQL + "), '') AS last_transmit_at, bool_and(o.is_import_xml) AS xml_only, " +
  'count(DISTINCT d.tax_code)::int AS tax_codes ' +
  'FROM declaration_operators o JOIN declarations d ON d.declaration_no = o.declaration_no ' +
  "WHERE d.deleted_at IS NULL AND d.declared_at >= $1::date AND (o.official_pc <> '' OR o.provisional_pc <> '') " +
  'GROUP BY 1';
const UPSERT_MACHINE_SQL =
  'INSERT INTO ecus_machines (pc_name, kind, note, updated_by) VALUES ($1, $2, $3, $4) ' +
  'ON CONFLICT (pc_name) DO UPDATE SET kind = EXCLUDED.kind, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by';
const DELETE_OWNERS_SQL = 'DELETE FROM ecus_machine_owners WHERE pc_name = ANY($1::text[])';
const INSERT_OWNERS_SQL =
  'INSERT INTO ecus_machine_owners (pc_name, staff_name, effective_from, effective_to) ' +
  "SELECT $1, u.staff_name, NULLIF(u.effective_from, '')::date, NULLIF(u.effective_to, '')::date " +
  'FROM unnest($2::text[], $3::text[], $4::text[]) AS u(staff_name, effective_from, effective_to)';
const MARK_EXTERNAL_SQL =
  "INSERT INTO ecus_machines (pc_name, kind, updated_by) SELECT u.pc_name, 'external', $2 " +
  'FROM unnest($1::text[]) AS u(pc_name) ' +
  "ON CONFLICT (pc_name) DO UPDATE SET kind = 'external', updated_by = EXCLUDED.updated_by";
const MST_TOTAL_SQL =
  'SELECT count(*)::int AS total FROM declarations d ' +
  'WHERE d.deleted_at IS NULL AND d.tax_code = $1 AND d.declared_at >= $2::date';
const MST_BY_MACHINE_SQL =
  'SELECT ' + TRANSMIT_PC_SQL + ' AS pc, count(DISTINCT d.id)::int AS declarations ' +
  'FROM declarations d JOIN declaration_operators o ON o.declaration_no = d.declaration_no ' +
  "WHERE d.deleted_at IS NULL AND d.tax_code = $1 AND d.declared_at >= $2::date AND (o.official_pc <> '' OR o.provisional_pc <> '') " +
  'GROUP BY 1 ORDER BY 2 DESC, 1';

function str(value: unknown): string {
  return value == null ? '' : String(value);
}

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
      const unique = Array.from(new Set(pcNames.map((name) => str(name).trim()).filter(Boolean)));
      if (!unique.length) {
        return [];
      }
      const result = await pool.query(ENSURE_MACHINES_SQL, [unique, actor]);
      return (result?.rows ?? []).map((row: { pc_name?: unknown }) => str(row?.pc_name)).filter(Boolean);
    },

    async readMachines(): Promise<{ machines: MachineRow[]; owners: OwnerRow[] }> {
      const [machines, owners] = await Promise.all([pool.query(READ_MACHINES_SQL), pool.query(READ_OWNERS_SQL)]);
      return {
        machines: (machines?.rows ?? []).map((row: Record<string, unknown>) => ({
          pcName: str(row.pc_name),
          kind: str(row.kind),
          note: str(row.note),
        })),
        owners: (owners?.rows ?? []).map((row: Record<string, unknown>) => ({
          id: str(row.id),
          pcName: str(row.pc_name),
          staffName: str(row.staff_name),
          effectiveFrom: str(row.effective_from),
          effectiveTo: str(row.effective_to),
        })),
      };
    },

    async readMachineStats(sinceIsoDate: string): Promise<MachineStat[]> {
      const result = await pool.query(READ_MACHINE_STATS_SQL, [sinceIsoDate]);
      return (result?.rows ?? []).map((row: Record<string, unknown>) => ({
        pc: str(row.pc),
        declarations: Number(row.declarations) || 0,
        lastTransmitAt: str(row.last_transmit_at),
        xmlOnly: row.xml_only === true,
        distinctTaxCodes: Number(row.tax_codes) || 0,
      }));
    },

    /** Mot transaction: upsert may, xoa nguoi phu trach cu, chen danh sach moi; trigger tra 23P01 khi trung ngay. */
    async replaceMachine(input: ReplaceMachineInput): Promise<void> {
      await withPgTransaction(pool, async (client) => {
        await client.query(UPSERT_MACHINE_SQL, [input.pcName, input.kind, input.note, input.actor]);
        await client.query(DELETE_OWNERS_SQL, [[input.pcName]]);
        if (input.owners.length) {
          await client.query(INSERT_OWNERS_SQL, [
            input.pcName,
            input.owners.map((owner) => owner.staffName),
            input.owners.map((owner) => owner.effectiveFrom),
            input.owners.map((owner) => owner.effectiveTo),
          ]);
        }
      });
    },

    /** Mot transaction: cac may thanh 'external' (tao neu chua co), bo het nguoi phu trach. */
    async markExternal(pcNames: string[], actor: string): Promise<number> {
      if (!pcNames.length) {
        return 0;
      }
      return withPgTransaction(pool, async (client) => {
        const result = await client.query(MARK_EXTERNAL_SQL, [pcNames, actor]);
        await client.query(DELETE_OWNERS_SQL, [pcNames]);
        return typeof result?.rowCount === 'number' ? result.rowCount : pcNames.length;
      });
    },

    /** total = moi to khai cua MST tu ngay since; byMachine = to co may truyen, nhieu nhat truoc. */
    async readMstSummary(
      mst: string,
      sinceIsoDate: string,
    ): Promise<{ total: number; byMachine: Array<{ pc: string; declarations: number }> }> {
      const [total, byMachine] = await Promise.all([
        pool.query(MST_TOTAL_SQL, [mst, sinceIsoDate]),
        pool.query(MST_BY_MACHINE_SQL, [mst, sinceIsoDate]),
      ]);
      return {
        total: Number(total?.rows?.[0]?.total) || 0,
        byMachine: (byMachine?.rows ?? []).map((row: Record<string, unknown>) => ({
          pc: str(row.pc),
          declarations: Number(row.declarations) || 0,
        })),
      };
    },
  };
}

export type PostgresEcusOperatorsStore = ReturnType<typeof createPostgresEcusOperatorsStore>;
