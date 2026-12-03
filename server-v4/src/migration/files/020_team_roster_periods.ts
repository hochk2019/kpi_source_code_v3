/**
 * Migration 020: team roster periods (spec team-roster-upgrade, design muc 2).
 * - lead_member_key/aliases/left_on mo rong teams va team_members cho tai lieu roster moi.
 * - team_memberships: period [from, to] cua tung nguoi trong tung to; trigger constraint deferred
 *   tu choi period chong lan tren cung mot member khi commit (copy cua 016, so member_id).
 * - team_events: nhat ky lenh roster (chuyen to, cho nghi, ...) phuc vu lich su.
 * - Go-live: moi nguoi dang lam duoc coi nhu o to hien tai "tu dau" (daterange khong bien).
 * down giu lai 3 cot (xoa mat du lieu); moi lenh deu chay lai duoc.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE teams ADD COLUMN IF NOT EXISTS lead_member_key TEXT NOT NULL DEFAULT '';
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS aliases JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE team_members ADD COLUMN IF NOT EXISTS left_on DATE NULL;

UPDATE teams SET legacy_team_id = 'team-' || id WHERE legacy_team_id = '';
UPDATE team_members SET legacy_member_id = id WHERE legacy_member_id = '';

CREATE TABLE IF NOT EXISTS team_memberships (
  id BIGSERIAL PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES team_members(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  valid_during DATERANGE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_team_memberships_member ON team_memberships(member_id);

CREATE OR REPLACE FUNCTION team_memberships_reject_overlap()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.member_id = OLD.member_id AND NEW.valid_during = OLD.valid_during THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM team_memberships s WHERE s.id = NEW.id AND s.valid_during = NEW.valid_during
  ) THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM team_memberships o
    WHERE o.member_id = NEW.member_id AND o.id <> NEW.id AND o.valid_during && NEW.valid_during
  ) THEN
    RAISE EXCEPTION 'team_membership_overlap %', NEW.member_id USING ERRCODE = '23P01';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_team_memberships_no_overlap ON team_memberships;
CREATE CONSTRAINT TRIGGER trg_team_memberships_no_overlap
  AFTER INSERT OR UPDATE OF member_id, valid_during ON team_memberships
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION team_memberships_reject_overlap();

CREATE TABLE IF NOT EXISTS team_events (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  actor_username TEXT NOT NULL DEFAULT '',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO team_memberships (member_id, team_id, valid_during)
SELECT tm.id, tm.team_id, daterange(NULL, NULL, '[]')
FROM team_members tm
WHERE tm.snapshot_key = 'active' AND tm.active = 1
  AND NOT EXISTS (SELECT 1 FROM team_memberships x WHERE x.member_id = tm.id);
`;

const down = `
DROP TRIGGER IF EXISTS trg_team_memberships_no_overlap ON team_memberships;
DROP FUNCTION IF EXISTS team_memberships_reject_overlap();
DROP TABLE IF EXISTS team_memberships;
DROP TABLE IF EXISTS team_events;
`;

export const migration020: MigrationFile = {
  version: 20,
  name: 'team_roster_periods',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
