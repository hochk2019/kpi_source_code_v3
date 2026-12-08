/**
 * Migration 023: Vietnamese accent folding in SQL (spec ecus-operator-attribution, amendment T15).
 * The pure JS rule `fold()` (packages/domain/src/operatorRules.js) normalizes NFD, strips combining
 * marks, maps đ/Đ to d/D, collapses whitespace. The view in migration 022 compared names with
 * lower(btrim()) only, so 'Hà' and 'Ha' differed in SQL but matched in JS. This migration adds the
 * immutable function vn_fold(text) mirroring the JS fold (lowercase instead of uppercase — the view
 * only uses it for equality so the case direction does not matter) and recreates
 * declaration_operator_view with vn_fold on both sides of the name comparison.
 * Handles both precomposed (67 Vietnamese letters via translate) and decomposed (NFD combining
 * marks stripped) input, matching the JS normalize('NFD') behaviour.
 * Every statement can be run again safely (CREATE OR REPLACE / DROP ... IF EXISTS).
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE OR REPLACE FUNCTION vn_fold(input TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT btrim(regexp_replace(
    translate(
      regexp_replace(lower(coalesce(input, '')), '[' || chr(768) || '-' || chr(879) || ']', '', 'g'),
      'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ',
      'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'
    ),
    '\\s+', ' ', 'g'
  ));
$$;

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
      WHEN vn_fold(assignee) = '' THEN 'unassigned'
      WHEN vn_fold(assignee) = vn_fold(owner) THEN 'match'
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
DROP FUNCTION IF EXISTS vn_fold(TEXT);
`;

export const migration023: MigrationFile = {
  version: 23,
  name: 'vn_fold',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
