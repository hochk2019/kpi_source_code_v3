import { describe, expect, it } from 'vitest';

import { computeChecksum } from '../../server-v4/src/migration/migrationEngine.js';
import { allMigrations } from '../../server-v4/src/migration/files/index.js';

describe('Migration Files Registry', () => {
  it('exports a non-empty array of migrations', () => {
    expect(allMigrations.length).toBeGreaterThan(0);
  });

  it('all migrations have unique version numbers', () => {
    const versions = allMigrations.map((m) => m.version);
    const unique = new Set(versions);
    expect(unique.size).toBe(versions.length);
  });

  it('all migrations are sorted by version ascending', () => {
    for (let i = 1; i < allMigrations.length; i++) {
      expect(allMigrations[i]!.version).toBeGreaterThan(allMigrations[i - 1]!.version);
    }
  });

  it('all migrations have non-empty up and down SQL', () => {
    for (const m of allMigrations) {
      expect(m.up.trim().length).toBeGreaterThan(0);
      expect(m.down.trim().length).toBeGreaterThan(0);
    }
  });

  it('all migrations have correct checksums', () => {
    for (const m of allMigrations) {
      const expected = computeChecksum(m.up);
      expect(m.checksum).toBe(expected);
    }
  });

  it('all migrations have a non-empty name', () => {
    for (const m of allMigrations) {
      expect(m.name.length).toBeGreaterThan(0);
    }
  });
});

describe('Migration SQL Content', () => {
  it('migration 001 creates the update_updated_at function', () => {
    const m = allMigrations.find((m) => m.version === 1)!;
    expect(m.up).toContain('CREATE OR REPLACE FUNCTION update_updated_at()');
    expect(m.up).toContain('RETURNS TRIGGER');
    expect(m.up).toContain('NEW.updated_at = NOW()');
  });

  it('teams migration has FK from team_members to teams', () => {
    const m = allMigrations.find((m) => m.name === 'teams_schema')!;
    expect(m.up).toContain('REFERENCES teams(id) ON DELETE CASCADE');
  });

  it('declarations migration has created_at and updated_at columns', () => {
    const m = allMigrations.find((m) => m.name === 'declarations_schema')!;
    expect(m.up).toContain('created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()');
    expect(m.up).toContain('updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()');
    expect(m.up).toContain('trg_declarations_updated_at');
  });

  it('declaration_customs_channel migration adds customs_channel column', () => {
    const m = allMigrations.find((entry) => entry.name === 'declaration_customs_channel')!;
    expect(m).toBeDefined();
    expect(m.up).toContain('ALTER TABLE declarations ADD COLUMN IF NOT EXISTS customs_channel');
    expect(m.down).toContain('customs_channel');
  });

  it('slip_declaration_points migration adds declaration_points column', () => {
    const m = allMigrations.find((entry) => entry.name === 'slip_declaration_points')!;
    expect(m).toBeDefined();
    expect(m.up).toContain('ALTER TABLE kpi_adjustments ADD COLUMN IF NOT EXISTS declaration_points');
    expect(m.down).toContain('declaration_points');
  });

  it('slip_catalog_versions migration creates version history table', () => {
    const m = allMigrations.find((entry) => entry.name === 'slip_catalog_versions')!;
    expect(m).toBeDefined();
    expect(m.up).toContain('CREATE TABLE IF NOT EXISTS kpi_slip_catalog_versions');
    expect(m.down).toContain('DROP TABLE IF EXISTS kpi_slip_catalog_versions');
  });

  it('hq_offices migration adds office columns to declarations and the office catalog', () => {
    const m = allMigrations.find((m) => m.name === 'hq_offices')!;
    expect(m).toBeDefined();
    expect(m.up).toContain('ALTER TABLE declarations ADD COLUMN IF NOT EXISTS customs_office_code');
    expect(m.up).toContain('ALTER TABLE declarations ADD COLUMN IF NOT EXISTS customs_office_name');
    expect(m.up).toContain('CREATE TABLE IF NOT EXISTS hq_office_catalog');
    expect(m.up).toContain('ma_hq');
    expect(m.up).toContain('display_name');
    expect(m.up).toContain('18A3');
    expect(m.up).toContain('HQ Bắc Ninh');
    expect(m.down).toContain('customs_office_code');
    expect(m.down).toContain('hq_office_catalog');
  });

  it('hq_offices seed only carries verified public office codes', () => {
    const m = allMigrations.find((m) => m.name === 'hq_offices')!;
    expect(m.up).toContain('01PR');
    expect(m.up).toContain('28NJ');
    expect(m.up).toContain('18ID');
  });

  it('import_jobs migration adds FK from declarations.import_job_id to import_jobs', () => {
    const m = allMigrations.find((m) => m.name === 'import_jobs_schema')!;
    expect(m.up).toContain('fk_declarations_import_job_id');
    expect(m.up).toContain('REFERENCES import_jobs(id)');
  });

  it('kpi_adjustments migration has FK to team_members and teams', () => {
    const m = allMigrations.find((m) => m.name === 'kpi_adjustments_schema')!;
    expect(m.up).toContain('REFERENCES team_members(id) ON DELETE SET NULL');
    expect(m.up).toContain('REFERENCES teams(id) ON DELETE SET NULL');
  });

  it('mst_assignments migration has FK to team_members and teams', () => {
    const m = allMigrations.find((m) => m.name === 'mst_assignments_schema')!;
    expect(m.up).toContain('import_member_id TEXT NULL REFERENCES team_members(id)');
    expect(m.up).toContain('export_member_id TEXT NULL REFERENCES team_members(id)');
    expect(m.up).toContain('REFERENCES teams(id) ON DELETE SET NULL');
  });

  it('declaration_events migration has FK to declarations', () => {
    const m = allMigrations.find((m) => m.name === 'declaration_events_schema')!;
    expect(m.up).toContain('REFERENCES declarations(id) ON DELETE CASCADE');
  });

  it('declaration_events audit migration drops the FK so hard-delete events can be recorded', () => {
    const m = allMigrations.find((m) => m.name === 'declaration_events_audit_no_fk')!;
    expect(m.version).toBe(12);
    expect(m.up).toContain('DROP CONSTRAINT IF EXISTS declaration_events_declaration_id_fkey');
  });

  it('migration 013 adds soft delete columns', () => {
    const m = allMigrations.find((m) => m.name === 'kpi_adjustments_soft_delete')!;
    expect(m.version).toBe(13);
    expect(m.up).toContain('ADD COLUMN IF NOT EXISTS deleted_at');
    expect(m.up).toContain('ADD COLUMN IF NOT EXISTS deleted_by_account_id');
    expect(m.up).toContain('idx_kpi_adjustments_active_month_status');
    expect(m.down).not.toContain('DROP COLUMN');
  });

  it('migration 014 adds the rule key and the rule-set history table', () => {
    const m = allMigrations.find((m) => m.name === 'kpi_rule_sets_history')!;
    expect(m.version).toBe(14);
    expect(m.up).toContain('uq_kpi_rule_sets_rule_key');
    expect(m.up).toContain('CREATE TABLE IF NOT EXISTS kpi_rule_set_history');
    expect(m.up).not.toContain('REFERENCES kpi_rule_sets');
  });

  it('migration 015 adds captured names, the unique key and keeps history when a row is deleted', () => {
    const m = allMigrations.find((m) => m.name === 'mst_assignments_write_path')!;
    expect(m.version).toBe(15);
    expect(m.up).toContain('uq_mst_assignments_tax_code_valid_during');
    expect(m.up).toContain('DROP CONSTRAINT IF EXISTS mst_assignment_events_assignment_id_fkey');
    expect(m.up).toContain('person_import_name');
    expect(m.down).not.toContain('DROP COLUMN');
  });

  it('migration 016 adds assignment origins and rejects overlapping periods', () => {
    const m = allMigrations.find((m) => m.name === 'mst_assignment_periods')!;
    expect(m.version).toBe(16);
    expect(m.checksum).toBe('2c1bc596c65d6892');
    expect(m.up).toContain("ALTER TABLE mst_assignments ADD COLUMN IF NOT EXISTS origin TEXT NOT NULL DEFAULT 'manual';");
    expect(m.up).toContain('CREATE OR REPLACE FUNCTION mst_assignments_reject_overlap()');
    expect(m.up).toContain('DROP TRIGGER IF EXISTS trg_mst_assignments_no_overlap ON mst_assignments;');
    expect(m.up).toContain('CREATE CONSTRAINT TRIGGER trg_mst_assignments_no_overlap');
    expect(m.down).toContain('DROP TRIGGER IF EXISTS trg_mst_assignments_no_overlap ON mst_assignments;');
    expect(m.down).toContain('DROP FUNCTION IF EXISTS mst_assignments_reject_overlap();');
    expect(m.down).not.toContain('DROP COLUMN');
  });

  it('migration 017 creates the customs agency catalog and seeds existing binding names', () => {
    const m = allMigrations.find((m) => m.name === 'customs_agencies')!;
    expect(m.version).toBe(17);
    expect(m.up).toContain('CREATE TABLE IF NOT EXISTS customs_agencies');
    expect(m.up).toContain('label_normalized TEXT NOT NULL');
    expect(m.up).toContain('CREATE UNIQUE INDEX IF NOT EXISTS idx_customs_agencies_label');
    expect(m.up).toContain('CREATE UNIQUE INDEX IF NOT EXISTS idx_customs_agencies_tax_code');
    expect(m.up).toContain("ON customs_agencies(tax_code) WHERE tax_code <> '';");
    expect(m.up).toContain('CREATE TRIGGER trg_customs_agencies_updated_at');
    expect(m.up).toContain('INSERT INTO customs_agencies (short_name, label, label_normalized)');
    expect(m.up).toContain('FROM tax_code_agency_binding_agents');
    expect(m.up).toContain('GROUP BY agent_name_normalized');
    expect(m.up).toContain('ON CONFLICT (label_normalized) DO NOTHING;');
    expect(m.up).not.toContain('ALTER TABLE tax_code_agency_bindings');
    expect(m.down).toContain('DROP TABLE IF EXISTS customs_agencies');
  });

  it('migration 018 adds the licence reconcile stamp columns to declarations', () => {
    const m = allMigrations.find((m) => m.name === 'declaration_license_reconcile')!;
    expect(m.version).toBe(18);
    expect(m.up).toContain('ALTER TABLE declarations ADD COLUMN IF NOT EXISTS license_reconciled_at TIMESTAMPTZ NULL;');
    expect(m.up).toContain('ALTER TABLE declarations ADD COLUMN IF NOT EXISTS license_rule_stamp TEXT NULL;');
    expect(m.up).toContain('CREATE INDEX IF NOT EXISTS idx_declarations_license_rule_stamp');
    expect(m.up).toContain('ON declarations (license_rule_stamp) WHERE deleted_at IS NULL;');
    expect(m.up).not.toContain('UPDATE declarations');
    expect(m.down).toContain('DROP INDEX IF EXISTS idx_declarations_license_rule_stamp;');
    expect(m.down).toContain('ALTER TABLE declarations DROP COLUMN IF EXISTS license_rule_stamp;');
    expect(m.down).toContain('ALTER TABLE declarations DROP COLUMN IF EXISTS license_reconciled_at;');
  });

  it('migration 019 creates the rule timeline with one current entry per start date and one baseline', () => {
    const m = allMigrations.find((m) => m.name === 'kpi_rule_timeline')!;
    expect(m.version).toBe(19);
    expect(m.up).toContain('CREATE TABLE IF NOT EXISTS kpi_rule_timeline');
    expect(m.up).toContain('effective_from DATE NULL');
    expect(m.up).toContain('snapshot JSONB NOT NULL');
    expect(m.up).toContain('superseded_at TIMESTAMPTZ NULL');
    expect(m.up).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_rule_timeline_current_from');
    expect(m.up).toContain('WHERE superseded_at IS NULL AND effective_from IS NOT NULL');
    expect(m.up).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_rule_timeline_current_baseline');
    expect(m.up).toContain('WHERE superseded_at IS NULL AND effective_from IS NULL');
    expect(m.up).not.toContain('REFERENCES kpi_rule_sets');
    expect(m.down).toContain('DROP TABLE IF EXISTS kpi_rule_timeline');
  });


  it('migration 020 creates roster periods, the overlap guard, the event log and go-live periods', () => {
    const m = allMigrations.find((m) => m.name === 'team_roster_periods')!;
    expect(m.version).toBe(20);
    expect(m.up).toContain("ALTER TABLE teams ADD COLUMN IF NOT EXISTS lead_member_key TEXT NOT NULL DEFAULT '';");
    expect(m.up).toContain("ALTER TABLE team_members ADD COLUMN IF NOT EXISTS aliases JSONB NOT NULL DEFAULT '[]'::jsonb;");
    expect(m.up).toContain('ALTER TABLE team_members ADD COLUMN IF NOT EXISTS left_on DATE NULL;');
    expect(m.up).toContain("UPDATE teams SET legacy_team_id = 'team-' || id WHERE legacy_team_id = '';");
    expect(m.up).toContain("UPDATE team_members SET legacy_member_id = id WHERE legacy_member_id = '';");
    expect(m.up).toContain('CREATE TABLE IF NOT EXISTS team_memberships');
    expect(m.up).toContain('valid_during DATERANGE NOT NULL');
    expect(m.up).toContain('member_id TEXT NOT NULL REFERENCES team_members(id) ON DELETE CASCADE');
    expect(m.up).toContain('team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE');
    expect(m.up).toContain('CREATE INDEX IF NOT EXISTS idx_team_memberships_member');
    expect(m.up).toContain('CREATE OR REPLACE FUNCTION team_memberships_reject_overlap()');
    expect(m.up).toContain('o.member_id = NEW.member_id');
    expect(m.up).toContain('team_membership_overlap %');
    expect(m.up).toContain('trg_team_memberships_no_overlap');
    expect(m.up).toContain('DEFERRABLE INITIALLY DEFERRED');
    expect(m.up).toContain('CREATE TABLE IF NOT EXISTS team_events');
    expect(m.up).toContain('event_type TEXT NOT NULL');
    expect(m.up).toContain('INSERT INTO team_memberships (member_id, team_id, valid_during)');
    expect(m.up).toContain("tm.snapshot_key = 'active' AND tm.active = 1");
    expect(m.up).toContain('NOT EXISTS');
    expect(m.up).not.toContain('CREATE EXTENSION');
    expect(m.down).toContain('DROP TRIGGER IF EXISTS trg_team_memberships_no_overlap');
    expect(m.down).toContain('DROP FUNCTION IF EXISTS team_memberships_reject_overlap');
    expect(m.down).toContain('DROP TABLE IF EXISTS team_memberships');
    expect(m.down).toContain('DROP TABLE IF EXISTS team_events');
    expect(m.down).not.toContain('DROP COLUMN');
  });

  it('migration 021 adds late_arrival_at and the page indexes to declarations', () => {
    const m = allMigrations.find((m) => m.name === 'declarations_page')!;
    expect(m.version).toBe(21);
    expect(m.up).toContain('ALTER TABLE declarations ADD COLUMN IF NOT EXISTS late_arrival_at TIMESTAMPTZ NULL;');
    expect(m.up).toContain('CREATE INDEX IF NOT EXISTS idx_declarations_live_order');
    expect(m.up).toContain('ON declarations (declared_at DESC, declaration_no DESC, branch_code DESC) WHERE deleted_at IS NULL;');
    expect(m.up).toContain('CREATE INDEX IF NOT EXISTS idx_declarations_created_at ON declarations (created_at);');
    expect(m.up).toContain('CREATE INDEX IF NOT EXISTS idx_declarations_late');
    expect(m.up).toContain('ON declarations (late_arrival_at) WHERE late_arrival_at IS NOT NULL;');
    expect(m.up).toContain('CREATE INDEX IF NOT EXISTS idx_declarations_staff_live');
    expect(m.up).toContain('ON declarations (staff_name_snapshot) WHERE deleted_at IS NULL;');
    expect(m.up).not.toContain('CREATE EXTENSION');
    expect(m.down).toContain('DROP INDEX IF EXISTS idx_declarations_staff_live;');
    expect(m.down).toContain('DROP INDEX IF EXISTS idx_declarations_late;');
    expect(m.down).toContain('DROP INDEX IF EXISTS idx_declarations_created_at;');
    expect(m.down).toContain('DROP INDEX IF EXISTS idx_declarations_live_order;');
    expect(m.down).toContain('ALTER TABLE declarations DROP COLUMN IF EXISTS late_arrival_at;');
  });

  it('all entity tables have updated_at triggers', () => {
    const triggerMigrations = allMigrations.filter(
      (m) =>
        m.version >= 2 &&
        m.name !== 'partner_profiles' && // Chỉ ghi nối tiếp phiên bản tên và xác nhận, không sửa bản cũ.
        m.name !== 'declaration_events_schema' &&
        m.name !== 'declaration_events_audit_no_fk' &&
        m.name !== 'kpi_adjustments_soft_delete' &&
        m.name !== 'kpi_rule_sets_history' &&
        m.name !== 'mst_assignments_write_path' &&
        m.name !== 'mst_assignment_periods' &&
        m.name !== 'declaration_license_reconcile' &&
        m.name !== 'kpi_rule_timeline' &&
        m.name !== 'team_roster_periods' &&
        m.name !== 'declarations_page' &&
        m.name !== 'vn_fold' &&
        m.name !== 'team_kind' &&
        m.name !== 'hq_offices' &&
        m.name !== 'hq_office_catalog_names' &&
        m.name !== 'hq_office_ck_short_names' &&
        m.name !== 'admin_area' &&
        m.name !== 'declaration_customs_channel' &&
        m.name !== 'slip_declaration_points' &&
        m.name !== 'slip_catalog_versions' &&
        m.name !== 'company_name_case' &&
        // ai_assistant: bảng của trợ lý tự đặt updated_at trong câu ghi, không dùng trigger.
        m.name !== 'ai_assistant' &&
        // report_delivery_runs: nhật ký gửi chỉ ghi thêm, không có updated_at.
        m.name !== 'report_delivery_runs' &&
        // Vai trò khách chỉ ghi khi tạo. Phản hồi cảnh báo tự đặt thời điểm ghi.
        m.name !== 'service_customers' &&
        m.name !== 'operator_review' &&
        // Lịch sử vai trò chỉ ghi thêm, thời điểm lưu đặt lúc INSERT.
        m.name !== 'mst_commercial_roles' &&
        m.name !== 'slip_beneficiary' &&
        // Chỉ thêm cột và chỉ mục vào hai bảng hiện hữu.
        m.name !== 'multiple_payers',
    );
    for (const m of triggerMigrations) {
      expect(m.up).toContain('EXECUTE FUNCTION update_updated_at()');
    }
  });

  it('all entity tables have indexes on WHERE/JOIN columns', () => {
    // teams: snapshot_key, sort_order
    const teams = allMigrations.find((m) => m.name === 'teams_schema')!;
    expect(teams.up).toContain('idx_teams_snapshot_key_sort_order');
    expect(teams.up).toContain('idx_team_members_team_id_sort_order');

    // declarations: declaration_no, branch_code, declared_at, tax_code, deleted_at
    const decl = allMigrations.find((m) => m.name === 'declarations_schema')!;
    expect(decl.up).toContain('idx_declarations_declaration_no_branch_code');
    expect(decl.up).toContain('idx_declarations_declared_at');
    expect(decl.up).toContain('idx_declarations_tax_code');
    expect(decl.up).toContain('idx_declarations_deleted_at');

    // kpi_adjustments: month_start, status
    const adj = allMigrations.find((m) => m.name === 'kpi_adjustments_schema')!;
    expect(adj.up).toContain('idx_kpi_adjustments_month_status');

    // mst_assignments: tax_code, status, valid_during
    const mst = allMigrations.find((m) => m.name === 'mst_assignments_schema')!;
    expect(mst.up).toContain('idx_mst_assignments_tax_code');
    expect(mst.up).toContain('idx_mst_assignments_status');
    expect(mst.up).toContain('idx_mst_assignments_valid_during');
  });
});

describe('Migration 023: vn_fold Vietnamese accent folding (T15)', () => {
  it('creates the immutable vn_fold function and uses it for the name comparison', () => {
    const m = allMigrations.find((m) => m.version === 23)!;
    expect(m).toBeDefined();
    expect(m.up).toContain('CREATE OR REPLACE FUNCTION vn_fold(input TEXT)');
    expect(m.up).toContain('IMMUTABLE');
    // the view's match branch must compare folded names on BOTH sides
    expect(m.up).toContain('WHEN vn_fold(assignee) = vn_fold(owner) THEN');
    expect(m.up).not.toContain('lower(btrim(assignee)) = lower(btrim(owner))');
    // down restores the 022 comparison so a rollback is exact
    expect(m.down).toContain('lower(btrim(assignee)) = lower(btrim(owner))');
    expect(m.down).toContain('DROP FUNCTION IF EXISTS vn_fold(TEXT)');
  });

  it('the vietnamese letter mapping has 67 aligned characters matching the JS fold()', async () => {
    const { fold } = await import('../../packages/domain/src/operatorRules.js');
    const m = allMigrations.find((m) => m.version === 23)!;
    const strings = [...m.up.matchAll(/'([^']*)'/g)].map((x) => x[1]);
    const from = strings.find((s) => s.includes('à') && s.includes('đ'))!;
    const to = strings.find((s) => /^[aeiouyd]+$/.test(s) && s.length > 60)!;
    expect(from).toBeDefined();
    expect(to).toBeDefined();
    const fromChars = [...from];
    const toChars = [...to];
    expect(fromChars.length).toBe(67);
    expect(toChars.length).toBe(67);
    // simulate the SQL translate() for every mapped character and compare with the JS fold
    const map = new Map(fromChars.map((c, i) => [c, toChars[i]]));
    for (const [src, base] of map) {
      const simulated = map.get(src)!;
      expect(simulated, 'mapping of ' + src).toBe(base);
      expect(fold(src).toLowerCase(), 'fold(' + src + ')').toBe(base);
      expect(fold(src.toUpperCase()).toLowerCase(), 'fold(' + src.toUpperCase() + ')').toBe(base);
    }
    // every vowel group must cover the five tone marks plus the plain letter
    for (const vowel of ['a', 'e', 'i', 'o', 'u', 'y']) {
      const count = [...map.values()].filter((v) => v === vowel).length;
      expect(count, 'group ' + vowel).toBeGreaterThanOrEqual(5);
    }
    expect(map.get('đ')).toBe('d');
  });
});

describe('Migration 024: team_kind (spec team-roster-manager-dates, design 3.1)', () => {
  it('adds the kind column with default team and the check constraint', () => {
    const m = allMigrations.find((m) => m.version === 24)!;
    expect(m).toBeDefined();
    expect(m.up).toContain('ALTER TABLE teams ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT');
    expect(m.up).toContain("CHECK (kind IN ('team', 'management'))");
    expect(m.down).toContain('teams_kind_check');
    expect(m.down).toContain('DROP COLUMN');
  });
});

describe('Migration 026: hq_office_catalog_names (bead cng-4cgk)', () => {
  // Nguon chuan doc lap: file "Danh muc hai quan.xls" Lan trich tu ECUS (286 ma duy nhat)
  // va vi du chinh Lan neu — 28PL phai hien "HQ Hưng Yên" thay vi "HQHUNGYEN".
  const migration = () => allMigrations.find((m) => m.version === 26)!;

  // Tach cac tuple ('MA', 'TEN HIEN THI', 'TEN THO') trong khoi VALUES cua cau INSERT.
  function parseSeedTuples(up: string): Array<[string, string, string]> {
    const tuplePattern = /\('([0-9A-Z]{4})', '((?:[^']|'')*)', '((?:[^']|'')*)'\)/g;
    return [...up.matchAll(tuplePattern)].map((match) => [
      match[1]!,
      match[2]!.replace(/''/g, "'"),
      match[3]!.replace(/''/g, "'"),
    ]);
  }

  it('ton tai trong registry voi ten hq_office_catalog_names', () => {
    const m = migration();
    expect(m).toBeDefined();
    expect(m.name).toBe('hq_office_catalog_names');
  });

  it('upsert lampluot: ghi de display_name khi trung ma, khong dong cham raw_name da co', () => {
    const up = migration().up;
    expect(up).toContain('ON CONFLICT (ma_hq) DO UPDATE');
    expect(up).toContain('display_name = EXCLUDED.display_name');
    // raw_name chi duoc chen cho dong moi — conflict khong duoc ghi de (tranh xoa ten that dong bo da hoc)
    expect(up).not.toMatch(/DO UPDATE SET[^;]*raw_name = EXCLUDED\.raw_name/);
  });

  it('mang dung 286 muc tu file ECUS cua Lan, ma duy nhat, ten sach', () => {
    const tuples = parseSeedTuples(migration().up);
    expect(tuples.length).toBe(286);
    const codes = new Set(tuples.map(([ma]) => ma));
    expect(codes.size).toBe(286);
    for (const [, displayName] of tuples) {
      expect(displayName.length).toBeGreaterThan(0);
      expect(displayName).not.toMatch(/ {2}/); // khong con nhieu cach kep cua file goc
      expect(displayName).toBe(displayName.trim());
    }
  });

  it('quy tac "Hải quan X" -> "HQ X" dung vi du Lan duyet', () => {
    const tuples = parseSeedTuples(migration().up);
    const byCode = new Map(tuples.map(([ma, ten]) => [ma, ten]));
    // Vi du chinh Lan neu trong yeu cau:
    expect(byCode.get('28PL')).toBe('HQ Hưng Yên');
    // Cac ma dang hien ten tho trong du lieu that tren server test:
    expect(byCode.get('29PF')).toBe('HQ Vinh');
    expect(byCode.get('28PE')).toBe('HQ Nam Định');
    expect(byCode.get('01M1')).toBe('HQ Hòa Lạc');
    expect(byCode.get('01NV')).toBe('HQ Khu công nghiệp Bắc Thăng Long');
    // Nhom "cua khau" viet hoa chu cai dau phan con lai:
    expect(byCode.get('01B1')).toBe('HQ Cửa khẩu sân bay quốc tế Nội Bài');
    expect(byCode.get('27F1')).toBe('HQ Cửa khẩu cảng Thanh Hóa');
    expect(byCode.get('47NG')).toBe('HQ Cửa khẩu cảng Nhơn Trạch');
    expect(byCode.get('03PA')).toBe('HQ Khu chế xuất và khu công nghiệp Hải Phòng');
    // Giu nguyen cac muc seed da dung tu truoc:
    expect(byCode.get('18A3')).toBe('HQ Bắc Ninh');
    expect(byCode.get('01E1')).toBe('HQ Bắc Hà Nội');
  });

  it('ten khong bat dau bang "Hải quan" duoc giu nguyen tu file', () => {
    const tuples = parseSeedTuples(migration().up);
    const byCode = new Map(tuples.map(([ma, ten]) => [ma, ten]));
    expect(byCode.get('03YY')).toBe('Đội Thông quan – Chi cục Hải quan khu vực III');
  });
});

describe('Migration 027: hq_office_ck_short_names (bead cng-4cgk — Lan chon dang ngan)', () => {
  // Lan duyet dang ngan "HQ CK Thanh Hóa" thay "HQ Cửa khẩu cảng Thanh Hóa":
  // bo tu "cửa khẩu" va tu loai hinh (cảng / sân bay / ga / đường).
  // NGOAI LE giu loai hinh: noi co CA sân bay LAN cảng (Da Nang, Cam Ranh) — bo thi mat phan biet.
  const migration = () => allMigrations.find((m) => m.version === 27)!;

  // Tach cac cap UPDATE ... SET display_name = 'TEN' WHERE ma_hq IN ('MA1','MA2')
  function parseUpdates(up: string): Map<string, string> {
    const out = new Map<string, string>();
    const pattern = /UPDATE hq_office_catalog SET display_name = '((?:[^']|'')*)' WHERE ma_hq IN \(([^)]+)\)/g;
    for (const match of up.matchAll(pattern)) {
      const name = match[1]!.replace(/''/g, "'");
      const codes = [...match[2]!.matchAll(/'([0-9A-Z]{4})'/g)].map((c) => c[1]!);
      for (const code of codes) out.set(code, name);
    }
    return out;
  }

  it('ton tai trong registry voi ten hq_office_ck_short_names', () => {
    const m = migration();
    expect(m).toBeDefined();
    expect(m.name).toBe('hq_office_ck_short_names');
  });

  it('rut gon dung vi du Lan duyet: 27F1 -> "HQ CK Thanh Hóa"', () => {
    const names = parseUpdates(migration().up);
    expect(names.get('27F1')).toBe('HQ CK Thanh Hóa');
    expect(names.get('01B1')).toBe('HQ CK Nội Bài');
    expect(names.get('47NG')).toBe('HQ CK Nhơn Trạch');
  });

  it('ngoai le giu loai hinh o noi co ca sân bay lan cảng', () => {
    const names = parseUpdates(migration().up);
    expect(names.get('34AB')).toBe('HQ CK sân bay Đà Nẵng');
    expect(names.get('34CE')).toBe('HQ CK cảng Đà Nẵng');
    expect(names.get('41AB')).toBe('HQ CK sân bay Cam Ranh');
    expect(names.get('41CC')).toBe('HQ CK cảng Cam Ranh');
  });

  it('xu ly loi lap tu "cửa khẩu cửa khẩu" cua file goc', () => {
    const names = parseUpdates(migration().up);
    expect(names.get('12H1')).toBe('HQ CK Quốc tế Ma Lù Thàng');
  });

  it('phu dung 130 ma nhom cua khau, khong dong ma ngoai nhom, ten sach', () => {
    const names = parseUpdates(migration().up);
    expect(names.size).toBe(130);
    expect(names.has('28PL')).toBe(false); // nhom tinh — khong phai cua khau
    expect(names.has('18A3')).toBe(false);
    for (const [, name] of names) {
      expect(name.startsWith('HQ CK ')).toBe(true);
      expect(name).not.toMatch(/ {2}/);
      expect(name).toBe(name.trim());
    }
  });

  it('khong viet lai raw_name va chay lai an toan', () => {
    const up = migration().up;
    expect(up).not.toContain('raw_name');
    // UPDATE thuan tuy — von idempotent; down khoi phuc dang dai cua migration 026
    expect(migration().down).toContain('HQ Cửa khẩu cảng Thanh Hóa');
  });
});

describe('migration 028 admin_area', () => {
  const migration028 = () => {
    const found = allMigrations.find((m) => m.version === 28);
    expect(found).toBeDefined();
    return found!;
  };

  it('giữ nhật ký báo cáo và nối khách dịch vụ, xác minh người làm', () => {
    expect(allMigrations.find(m => m.version === 34)?.name).toBe('report_delivery_runs');
    expect(allMigrations.find(m => m.version === 35)?.up).toContain('service_date DATE');
    const operator = allMigrations.find(m => m.version === 36);
    expect(operator?.name).toBe('operator_review');
    expect(operator?.up).toContain('CREATE TABLE IF NOT EXISTS operator_signal_ack');
    expect(operator?.up).toContain('ADD COLUMN IF NOT EXISTS review_meta JSONB');
  });

  it('lưu lịch sử vai trò MST riêng với dữ liệu gán, đại lý và KPI', () => {
    const roles = allMigrations.find(m => m.version === 37);
    expect(roles?.up).toContain('PRIMARY KEY (tax_code, revision)');
    expect(roles?.up).toContain('CHECK (opens_declarations OR handles_services)');
    expect(roles?.up).not.toMatch(/ALTER TABLE|UPDATE mst_assignments|UPDATE kpi_adjustments/);
  });

  it('thêm quan hệ đồng thời và quyết định từng tờ, không ghi lại dữ liệu cũ', () => {
    const up = allMigrations.find(m => m.version === 39)?.up;
    expect(up).toContain('additional_agencies');
    expect(up).toContain('payer_decision');
    expect(up).not.toMatch(/UPDATE |DELETE FROM|INSERT INTO/);
  });

  it('bổ sung doanh nghiệp được phục vụ mà không ghi lại phiếu lịch sử', () => {
    const beneficiary = allMigrations.find(m => m.version === 38);
    expect(beneficiary?.up).toContain('ADD COLUMN IF NOT EXISTS beneficiary_tax_code TEXT');
    expect(beneficiary?.up).toContain('ADD COLUMN IF NOT EXISTS beneficiary_name TEXT');
    expect(beneficiary?.up).not.toMatch(/UPDATE|NOT NULL/);
  });

  it('up tao ba bang moi', () => {
    const up = migration028().up;
    expect(up).toContain('CREATE TABLE IF NOT EXISTS system_events');
    expect(up).toContain('CREATE TABLE IF NOT EXISTS access_machines');
    expect(up).toContain('CREATE TABLE IF NOT EXISTS access_daily');
  });

  it('up co chin cau ADD COLUMN IF NOT EXISTS', () => {
    const up = migration028().up;
    const matches = up.match(/ADD COLUMN IF NOT EXISTS/g) ?? [];
    expect(matches.length).toBe(9);
    expect(up).toContain('ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS must_change_password');
    expect(up).toContain('ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS last_login_at');
    expect(up).toContain('ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS failed_login_count');
    expect(up).toContain('ALTER TABLE auth_accounts ADD COLUMN IF NOT EXISTS locked_until');
    expect(up).toContain('ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS last_seen_at');
    expect(up).toContain('ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS ip');
    expect(up).toContain('ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS machine_name');
    expect(up).toContain('ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS user_agent');
    expect(up).toContain('ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS view_as_by');
  });

  it('up co UPDATE auth_accounts don quyen thua cua design 3.2', () => {
    const up = migration028().up;
    expect(up).toContain('UPDATE auth_accounts');
    expect(up).toContain('permissions_override');
    expect(up).toContain("- 'accountManage'");
    expect(up).toContain("- 'dataHealthManage'");
    expect(up).toContain("- 'aiAssistUse'");
    expect(up).toContain("- 'aiAssistManage'");
    expect(up).toContain("- 'notificationView'");
  });

  it('down go ba bang va chin cot', () => {
    const down = migration028().down;
    expect(down).toContain('DROP TABLE IF EXISTS system_events');
    expect(down).toContain('DROP TABLE IF EXISTS access_machines');
    expect(down).toContain('DROP TABLE IF EXISTS access_daily');
    const drops = down.match(/DROP COLUMN IF EXISTS/g) ?? [];
    expect(drops.length).toBe(9);
  });
});
