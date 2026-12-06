/**
 * Migration 021: declarations page (spec declarations-page-upgrade, design muc 2).
 * - late_arrival_at: dau thoi diem to khai ve muon duoc bo sung (dot 1 chi them cot,
 *   viec ghi nam o phan dong bo).
 * - idx_declarations_live_order: phuc vu ORDER BY cua trang danh sach moi.
 * - idx_declarations_created_at / idx_declarations_late / idx_declarations_staff_live:
 *   loc theo ngay tao, to ve muon, nhan vien tren tap con song.
 * - Moi lenh deu chay lai duoc. Khong CREATE EXTENSION: tim kiem dung ILIKE.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
ALTER TABLE declarations ADD COLUMN IF NOT EXISTS late_arrival_at TIMESTAMPTZ NULL;
CREATE INDEX IF NOT EXISTS idx_declarations_live_order
  ON declarations (declared_at DESC, declaration_no DESC, branch_code DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_declarations_created_at ON declarations (created_at);
CREATE INDEX IF NOT EXISTS idx_declarations_late
  ON declarations (late_arrival_at) WHERE late_arrival_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_declarations_staff_live
  ON declarations (staff_name_snapshot) WHERE deleted_at IS NULL;
`;

const down = `
DROP INDEX IF EXISTS idx_declarations_staff_live;
DROP INDEX IF EXISTS idx_declarations_late;
DROP INDEX IF EXISTS idx_declarations_created_at;
DROP INDEX IF EXISTS idx_declarations_live_order;
ALTER TABLE declarations DROP COLUMN IF EXISTS late_arrival_at;
`;

export const migration021: MigrationFile = {
  version: 21,
  name: 'declarations_page',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
