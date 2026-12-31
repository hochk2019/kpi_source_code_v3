/**
 * Migration file registry.
 * Each migration conforms to the MigrationFile interface (version, name, up, down, checksum).
 * Import all migration definitions and export them as a sorted array.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

import { migration001 } from './001_create_updated_at_trigger.js';
import { migration002 } from './002_hq_agencies_schema.js';
import { migration003 } from './003_auth_schema.js';
import { migration004 } from './004_teams_schema.js';
import { migration005 } from './005_declarations_schema.js';
import { migration006 } from './006_import_jobs_schema.js';
import { migration007 } from './007_kpi_rules_schema.js';
import { migration008 } from './008_kpi_adjustments_schema.js';
import { migration009 } from './009_mst_assignments_schema.js';
import { migration010 } from './010_declaration_events_schema.js';
import { migration011 } from './011_config_documents_schema.js';
import { migration012 } from './012_declaration_events_audit_no_fk.js';
import { migration013 } from './013_kpi_adjustments_soft_delete.js';
import { migration014 } from './014_kpi_rule_sets_history.js';
import { migration015 } from './015_mst_assignments_write_path.js';
import { migration016 } from './016_mst_assignment_periods.js';
import { migration017 } from './017_customs_agencies.js';
import { migration018 } from './018_declaration_license_reconcile.js';
import { migration019 } from './019_kpi_rule_timeline.js';
import { migration020 } from './020_team_roster_periods.js';
import { migration021 } from './021_declarations_page.js';
import { migration022 } from './022_ecus_operators.js';
import { migration023 } from './023_vn_fold.js';
import { migration024 } from './024_team_kind.js';
import { migration025 } from './025_hq_offices.js';
import { migration026 } from './026_hq_office_catalog_names.js';
import { migration027 } from './027_hq_office_ck_short_names.js';
import { migration028 } from './028_admin_area.js';
import { migration029 } from './029_declaration_customs_channel.js';
import { migration030 } from './030_slip_declaration_points.js';
import { migration031 } from './031_slip_catalog_versions.js';
import { migration032 } from './032_company_name_case.js';
import { migration033 } from './033_ai_assistant.js';
import { migration034 } from './034_report_delivery_runs.js';
import { migration035 } from './035_service_customers.js';
import { migration036 } from './036_operator_review.js';
import { migration037 } from './037_mst_commercial_roles.js';
import { migration038 } from './038_slip_beneficiary.js';
import { migration039 } from './039_multiple_payers.js';
import { migration040 } from './040_partner_profiles.js';
import { migration041 } from './041_declaration_pending.js';

export const allMigrations: MigrationFile[] = [
  migration001,
  migration002,
  migration003,
  migration004,
  migration005,
  migration006,
  migration007,
  migration008,
  migration009,
  migration010,
  migration011,
  migration012,
  migration013,
  migration014,
  migration015,
  migration016,
  migration017,
  migration018,
  migration019,
  migration020,
  migration021,
  migration022,
  migration023,
  migration024,
  migration025,
  migration026,
  migration027,
  migration028,
  migration029,
  migration030,
  migration031,
  migration032,
  migration033,
  migration034,
  migration035,
  migration036,
  migration037,
  migration038,
  migration039,
  migration040,
  migration041,
].sort((a, b) => a.version - b.version);

/**
 * Helper to define a migration with auto-computed checksum.
 */
export function defineMigration(version: number, name: string, up: string, down: string): MigrationFile {
  return { version, name, up, down, checksum: computeChecksum(up) };
}
