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

export type SettleCandidateRow = {
  id: string;
  key: string;
  taxCode: string;
  declaredAt: string;
  staff: string;
  team: string;
  reviewed: boolean;
  facts: Omit<OperatorFactsRow, 'declarationNo'> | null;
  decision: {
    decision: 'actual' | 'keep' | 'auto';
    staffBefore: string;
    teamBefore: string;
    staffAfter: string;
    teamAfter: string;
  } | null;
};

export type SettlementChangeInput = {
  id: string;
  choice: string;
  decision: 'actual' | 'keep' | 'auto' | null;
  writeStaff: boolean;
  beforeStaff: string;
  afterStaff: string;
  beforeTeam: string;
  afterTeam: string;
  /** Chia tu dong (C4): nguoi/to truoc lan chia dau tien, luu vao staff_before/team_before. */
  originStaff?: string;
  originTeam?: string;
};

const SETTLE_PROJECTION_SQL =
  "SELECT d.id::text AS id, COALESCE(d.declaration_no, '') || '_' || COALESCE(d.branch_code, '') AS key, " +
  "COALESCE(d.tax_code, '') AS tax_code, COALESCE(to_char(d.declared_at, 'YYYY-MM-DD'), '') AS declared_at, " +
  "COALESCE(d.staff_name_snapshot, '') AS staff, COALESCE(d.team_name_snapshot, '') AS team, d.reviewed IS TRUE AS reviewed, " +
  'f.declaration_no AS facts_no, f.is_import_xml, f.official_pc, f.official_at, f.official_local, f.provisional_pc, ' +
  'f.provisional_at, f.draft_pc, f.draft_fields, f.draft_last_at, ' +
  'c.decision, c.staff_before, c.team_before, c.staff_after, c.team_after ' +
  'FROM declarations d ' +
  'LEFT JOIN declaration_operators f ON f.declaration_no = d.declaration_no ' +
  'LEFT JOIN declaration_operator_decisions c ON c.declaration_id = d.id ';
const READ_SETTLE_CANDIDATES_SQL =
  SETTLE_PROJECTION_SQL +
  "WHERE d.deleted_at IS NULL AND (COALESCE(d.declaration_no, '') || '_' || COALESCE(d.branch_code, '')) = ANY($1::text[]) " +
  'ORDER BY d.declared_at, d.declaration_no';
// Design 5.1 readSplitCandidates: chi to cua MST dang chia (co dong mst_operator_modes);
// MST rong = moi MST chia; khoang ngay tuy chon.
const READ_SPLIT_CANDIDATES_SQL =
  SETTLE_PROJECTION_SQL +
  'WHERE d.deleted_at IS NULL AND d.tax_code IN (SELECT m.tax_code FROM mst_operator_modes m) ' +
  "AND ($1::text = '' OR d.tax_code = $1) " +
  'AND ($2::date IS NULL OR d.declared_at >= $2::date) AND ($3::date IS NULL OR d.declared_at <= $3::date) ' +
  'ORDER BY d.tax_code, d.declared_at, d.declaration_no';
const READ_MST_MODES_SQL = 'SELECT tax_code FROM mst_operator_modes ORDER BY tax_code';
const PUT_MST_MODE_SQL =
  "INSERT INTO mst_operator_modes (tax_code, mode, updated_by, updated_at) VALUES ($1, 'split', $2, $3::timestamptz) " +
  'ON CONFLICT (tax_code) DO UPDATE SET updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by';
const DELETE_MST_MODE_SQL = 'DELETE FROM mst_operator_modes WHERE tax_code = $1';
// byStaff cua design 5.3: to cua MST tu ngay since quy duoc ve mot nguoi qua view.
const MST_BY_STAFF_SQL =
  'SELECT v.actual_staff AS staff, count(*)::int AS declarations ' +
  'FROM declarations d JOIN declaration_operator_view v ON v.declaration_id = d.id ' +
  "WHERE d.deleted_at IS NULL AND d.tax_code = $1 AND d.declared_at >= $2::date AND v.actual_staff <> '' " +
  'GROUP BY 1 ORDER BY 2 DESC, 1';

// Phong thu lan hai sau classify: khong bao gio cham to da ra soat hoac da xoa (design 5.1).
const UPDATE_SETTLED_DECLARATIONS_SQL =
  'UPDATE declarations d SET staff_name_snapshot = u.staff, team_name_snapshot = u.team ' +
  'FROM unnest($1::text[], $2::text[], $3::text[]) AS u(id, staff, team) ' +
  'WHERE d.id::text = u.id AND d.deleted_at IS NULL AND d.reviewed = FALSE';
const UPSERT_DECISIONS_SQL =
  'INSERT INTO declaration_operator_decisions (declaration_id, decision, staff_before, team_before, staff_after, team_after, decided_by, decided_at) ' +
  'SELECT d.id, u.decision, u.staff_before, u.team_before, u.staff_after, u.team_after, $7, $8::timestamptz ' +
  'FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[]) ' +
  'AS u(id, decision, staff_before, team_before, staff_after, team_after) ' +
  'JOIN declarations d ON d.id::text = u.id AND d.deleted_at IS NULL AND d.reviewed = FALSE ' +
  'ON CONFLICT (declaration_id) DO UPDATE SET decision = EXCLUDED.decision, staff_before = EXCLUDED.staff_before, ' +
  'team_before = EXCLUDED.team_before, staff_after = EXCLUDED.staff_after, team_after = EXCLUDED.team_after, ' +
  'decided_by = EXCLUDED.decided_by, decided_at = EXCLUDED.decided_at';
const DELETE_DECISIONS_SQL =
  'DELETE FROM declaration_operator_decisions c USING declarations d ' +
  'WHERE c.declaration_id = d.id AND d.id::text = ANY($1::text[]) AND d.deleted_at IS NULL AND d.reviewed = FALSE';
const INSERT_SETTLE_EVENTS_SQL =
  'INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at) ' +
  'SELECT d.id, $3, u.payload::jsonb, $4, $5::timestamptz ' +
  'FROM unnest($1::text[], $2::text[]) AS u(id, payload) ' +
  'JOIN declarations d ON d.id::text = u.id AND d.deleted_at IS NULL AND d.reviewed = FALSE';

function str(value: unknown): string {
  return value == null ? '' : String(value);
}

function mapCandidateRow(row: Record<string, unknown>): SettleCandidateRow {
  const decision = str(row.decision);
  return {
    id: str(row.id),
    key: str(row.key),
    taxCode: str(row.tax_code),
    declaredAt: str(row.declared_at),
    staff: str(row.staff),
    team: str(row.team),
    reviewed: row.reviewed === true,
    facts: row.facts_no
      ? {
          isImportXml: row.is_import_xml === true,
          officialPc: str(row.official_pc),
          officialAt: str(row.official_at),
          officialLocal: row.official_local === true,
          provisionalPc: str(row.provisional_pc),
          provisionalAt: str(row.provisional_at),
          draftPc: str(row.draft_pc),
          draftFields: Number(row.draft_fields) || 0,
          draftLastAt: str(row.draft_last_at),
        }
      : null,
    decision:
      decision === 'actual' || decision === 'keep' || decision === 'auto'
        ? {
            decision,
            staffBefore: str(row.staff_before),
            teamBefore: str(row.team_before),
            staffAfter: str(row.staff_after),
            teamAfter: str(row.team_after),
          }
        : null,
  };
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

    async readSettleCandidates(keys: string[]): Promise<SettleCandidateRow[]> {
      if (!keys.length) {
        return [];
      }
      const result = await pool.query(READ_SETTLE_CANDIDATES_SQL, [keys]);
      return (result?.rows ?? []).map(mapCandidateRow);
    },

    async readSplitCandidates(input: { mst?: string; from?: string; to?: string }): Promise<SettleCandidateRow[]> {
      const result = await pool.query(READ_SPLIT_CANDIDATES_SQL, [input.mst ?? '', input.from || null, input.to || null]);
      return (result?.rows ?? []).map(mapCandidateRow);
    },

    async readMstModes(): Promise<string[]> {
      const result = await pool.query(READ_MST_MODES_SQL);
      return (result?.rows ?? []).map((row: Record<string, unknown>) => str(row.tax_code)).filter(Boolean);
    },

    async putMstMode(taxCode: string, actor: string, now: string): Promise<void> {
      await pool.query(PUT_MST_MODE_SQL, [taxCode, actor, now]);
    },

    async deleteMstMode(taxCode: string): Promise<void> {
      await pool.query(DELETE_MST_MODE_SQL, [taxCode]);
    },

    async readMstByStaff(mst: string, sinceIsoDate: string): Promise<Array<{ staffName: string; declarations: number }>> {
      const result = await pool.query(MST_BY_STAFF_SQL, [mst, sinceIsoDate]);
      return (result?.rows ?? []).map((row: Record<string, unknown>) => ({
        staffName: str(row.staff),
        declarations: Number(row.declarations) || 0,
      }));
    },

    /**
     * Mot transaction (design 5.1): ghi nguoi/to cho cac to writeStaff, upsert hoac xoa dong quyet
     * dinh, mot su kien moi to. eventType 'operator_decision' (C2) hoac 'operator_auto' (C4).
     */
    async applySettlement(input: {
      changes: SettlementChangeInput[];
      actor: string;
      now: string;
      eventType?: string;
    }): Promise<number> {
      const { changes, actor, now } = input;
      if (!changes.length) {
        return 0;
      }
      const eventType = input.eventType ?? 'operator_decision';
      return withPgTransaction(pool, async (client) => {
        const writes = changes.filter((change) => change.writeStaff);
        if (writes.length) {
          await client.query(UPDATE_SETTLED_DECLARATIONS_SQL, [
            writes.map((change) => change.id),
            writes.map((change) => change.afterStaff),
            writes.map((change) => change.afterTeam),
          ]);
        }
        const upserts = changes.filter((change) => change.decision !== null);
        if (upserts.length) {
          await client.query(UPSERT_DECISIONS_SQL, [
            upserts.map((change) => change.id),
            upserts.map((change) => change.decision),
            upserts.map((change) => change.originStaff ?? change.beforeStaff),
            upserts.map((change) => change.originTeam ?? change.beforeTeam),
            upserts.map((change) => change.afterStaff),
            upserts.map((change) => change.afterTeam),
            actor,
            now,
          ]);
        }
        const deletes = changes.filter((change) => change.decision === null);
        if (deletes.length) {
          await client.query(DELETE_DECISIONS_SQL, [deletes.map((change) => change.id)]);
        }
        const events = await client.query(INSERT_SETTLE_EVENTS_SQL, [
          changes.map((change) => change.id),
          changes.map((change) =>
            JSON.stringify({
              choice: change.choice,
              decision: change.decision,
              beforeStaff: change.beforeStaff,
              afterStaff: change.afterStaff,
              beforeTeam: change.beforeTeam,
              afterTeam: change.afterTeam,
            }),
          ),
          eventType,
          actor,
          now,
        ]);
        return typeof events?.rowCount === 'number' ? events.rowCount : changes.length;
      });
    },
  };
}

export type PostgresEcusOperatorsStore = ReturnType<typeof createPostgresEcusOperatorsStore>;
