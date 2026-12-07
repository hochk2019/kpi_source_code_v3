/**
 * Migration 022: ECUS operator facts, machine ownership, operator decisions, MST split modes
 * and the declaration_operator_view (design section 2 of ecus-operator-attribution).
 * The overlap trigger of ecus_machine_owners follows migration 016: same error code 23P01,
 * NULL effective_from = from the beginning, NULL effective_to = still running, both bounds
 * inclusive — adapted to the two nullable DATE columns of this table.
 * Every statement can be run again safely (IF NOT EXISTS / CREATE OR REPLACE / DROP ... IF EXISTS).
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS declaration_operators (
  declaration_no TEXT PRIMARY KEY,
  is_import_xml BOOLEAN NOT NULL DEFAULT FALSE,
  official_pc TEXT NOT NULL DEFAULT '',
  official_at TEXT NOT NULL DEFAULT '',
  official_local BOOLEAN NOT NULL DEFAULT FALSE,
  provisional_pc TEXT NOT NULL DEFAULT '',
  provisional_at TEXT NOT NULL DEFAULT '',
  draft_pc TEXT NOT NULL DEFAULT '',
  draft_fields INTEGER NOT NULL DEFAULT 0,
  draft_last_at TEXT NOT NULL DEFAULT '',
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_declaration_operators_official_pc ON declaration_operators (official_pc);

CREATE TABLE IF NOT EXISTS declaration_operator_decisions (
  declaration_id TEXT PRIMARY KEY REFERENCES declarations(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('actual', 'keep', 'auto')),
  staff_before TEXT NOT NULL DEFAULT '',
  team_before TEXT NOT NULL DEFAULT '',
  staff_after TEXT NOT NULL DEFAULT '',
  team_after TEXT NOT NULL DEFAULT '',
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ecus_machines (
  pc_name TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'pending' CHECK (kind IN ('staff', 'external', 'shared', 'pending')),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT ''
);

DROP TRIGGER IF EXISTS trg_ecus_machines_updated_at ON ecus_machines;
CREATE TRIGGER trg_ecus_machines_updated_at
  BEFORE UPDATE ON ecus_machines
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE IF NOT EXISTS ecus_machine_owners (
  id BIGSERIAL PRIMARY KEY,
  pc_name TEXT NOT NULL REFERENCES ecus_machines(pc_name) ON DELETE CASCADE,
  staff_name TEXT NOT NULL,
  effective_from DATE NULL,
  effective_to DATE NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ecus_machine_owners_pc ON ecus_machine_owners (pc_name);

CREATE OR REPLACE FUNCTION ecus_machine_owners_no_overlap()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.pc_name IS NOT DISTINCT FROM OLD.pc_name
     AND NEW.effective_from IS NOT DISTINCT FROM OLD.effective_from
     AND NEW.effective_to IS NOT DISTINCT FROM OLD.effective_to THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM ecus_machine_owners o
    WHERE o.pc_name = NEW.pc_name AND o.id <> NEW.id
      AND (o.effective_to IS NULL OR NEW.effective_from IS NULL OR o.effective_to >= NEW.effective_from)
      AND (NEW.effective_to IS NULL OR o.effective_from IS NULL OR NEW.effective_to >= o.effective_from)
  ) THEN
    RAISE EXCEPTION 'machine_owner_overlap %', NEW.pc_name USING ERRCODE = '23P01';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_ecus_machine_owners_no_overlap ON ecus_machine_owners;
CREATE CONSTRAINT TRIGGER trg_ecus_machine_owners_no_overlap
  AFTER INSERT OR UPDATE OF pc_name, effective_from, effective_to ON ecus_machine_owners
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ecus_machine_owners_no_overlap();

CREATE TABLE IF NOT EXISTS mst_operator_modes (
  tax_code TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'split' CHECK (mode IN ('split')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT ''
);

DROP TRIGGER IF EXISTS trg_mst_operator_modes_updated_at ON mst_operator_modes;
CREATE TRIGGER trg_mst_operator_modes_updated_at
  BEFORE UPDATE ON mst_operator_modes
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE OR REPLACE VIEW declaration_operator_view AS
WITH base AS (
  SELECT d.id, d.declared_at, d.staff_name_snapshot AS assignee,
         f.declaration_no AS facts_no, f.is_import_xml, f.official_pc, f.official_local,
         f.provisional_pc, f.provisional_at, f.draft_pc, x.decision,
         CASE WHEN COALESCE(f.official_pc, '') = '' THEN NULL ELSE COALESCE(mo.kind, 'pending') END AS official_kind,
         CASE WHEN COALESCE(f.draft_pc, '') = '' THEN NULL ELSE COALESCE(md.kind, 'pending') END AS draft_kind,
         CASE WHEN COALESCE(f.provisional_pc, '') = '' THEN NULL ELSE COALESCE(mp.kind, 'pending') END AS provisional_kind
  FROM declarations d
  LEFT JOIN declaration_operators f ON f.declaration_no = d.declaration_no
  LEFT JOIN ecus_machines mo ON mo.pc_name = f.official_pc
  LEFT JOIN ecus_machines md ON md.pc_name = f.draft_pc
  LEFT JOIN ecus_machines mp ON mp.pc_name = f.provisional_pc
  LEFT JOIN declaration_operator_decisions x ON x.declaration_id = d.id
), picked AS (
  SELECT b.*,
    CASE WHEN official_kind IS NOT NULL AND official_kind <> 'shared' THEN 'official'
         WHEN draft_kind IS NOT NULL AND draft_kind <> 'shared' THEN 'draft'
         WHEN provisional_kind IS NOT NULL AND provisional_kind <> 'shared' THEN 'provisional'
         ELSE 'none' END AS source
  FROM base b
), resolved AS (
  SELECT p.*,
    CASE source WHEN 'official' THEN official_pc WHEN 'draft' THEN draft_pc WHEN 'provisional' THEN provisional_pc ELSE '' END AS pc,
    CASE source WHEN 'official' THEN official_kind WHEN 'draft' THEN draft_kind WHEN 'provisional' THEN provisional_kind END AS pc_kind,
    CASE source WHEN 'official' THEN COALESCE(official_local, FALSE) WHEN 'draft' THEN TRUE
                WHEN 'provisional' THEN (COALESCE(provisional_at, '') <> '' AND right(provisional_at, 8) <> '00:00:00')
                ELSE FALSE END AS entry_local
  FROM picked p
), owned AS (
  SELECT r.*, o.staff_name AS owner
  FROM resolved r
  LEFT JOIN ecus_machine_owners o
    ON o.pc_name = r.pc AND r.pc_kind = 'staff'
   AND (o.effective_from IS NULL OR o.effective_from <= r.declared_at)
   AND (o.effective_to IS NULL OR o.effective_to >= r.declared_at)
), stated AS (
  SELECT o.*,
    CASE
      WHEN facts_no IS NULL OR (source = 'none' AND official_kind IS NULL AND draft_kind IS NULL AND provisional_kind IS NULL) THEN 'no_data'
      WHEN decision = 'actual' THEN 'settled_actual'
      WHEN decision = 'keep' THEN 'settled_keep'
      WHEN decision = 'auto' THEN 'auto_split'
      WHEN source = 'none' THEN 'shared_only'
      WHEN pc_kind = 'external' THEN 'external'
      WHEN pc_kind = 'pending' AND is_import_xml AND NOT entry_local THEN 'external'
      WHEN pc_kind = 'pending' OR owner IS NULL THEN 'pending_machine'
      WHEN btrim(COALESCE(assignee, '')) = '' THEN 'unassigned'
      WHEN lower(btrim(assignee)) = lower(btrim(owner)) THEN 'match'
      ELSE 'mismatch'
    END AS state
  FROM owned o
)
SELECT id AS declaration_id, pc AS transmit_pc, source AS transmit_source,
  CASE
    WHEN state IN ('settled_actual', 'auto_split') THEN COALESCE(owner, assignee, '')
    WHEN state IN ('settled_keep', 'unassigned', 'match', 'mismatch') THEN COALESCE(owner, '')
    ELSE ''
  END AS actual_staff,
  state
FROM stated;
`;

const down = `
DROP VIEW IF EXISTS declaration_operator_view;
DROP TRIGGER IF EXISTS trg_ecus_machine_owners_no_overlap ON ecus_machine_owners;
DROP FUNCTION IF EXISTS ecus_machine_owners_no_overlap();
DROP TABLE IF EXISTS mst_operator_modes;
DROP TABLE IF EXISTS ecus_machine_owners;
DROP TABLE IF EXISTS ecus_machines;
DROP TABLE IF EXISTS declaration_operator_decisions;
DROP TABLE IF EXISTS declaration_operators;
`;

export const migration022: MigrationFile = {
  version: 22,
  name: 'ecus_operators',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
