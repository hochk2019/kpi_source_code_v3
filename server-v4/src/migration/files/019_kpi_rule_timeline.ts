/**
 * Migration 019: lịch áp dụng của bộ quy tắc KPI đang hiệu lực (điểm theo ngày tờ khai).
 * Mỗi dòng là một mốc: bản chụp bộ quy tắc đang áp dụng kèm ngày bắt đầu; effective_from NULL là
 * mốc gốc phủ mọi ngày trước mốc có ngày đầu tiên. Mốc bị thay giữ lại trong bảng (superseded_at)
 * để lịch sử còn tra được. Hai chỉ mục unique một phần bảo đảm tại một thời điểm chỉ có một mốc
 * hiệu lực cho mỗi ngày bắt đầu và nhiều nhất một mốc gốc.
 * Không có FK tới kpi_rule_sets (giống bảng lịch sử 014): xóa một bộ quy tắc không mất các mốc của nó.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS kpi_rule_timeline (
  id BIGSERIAL PRIMARY KEY,
  effective_from DATE NULL,
  rule_key TEXT NOT NULL,
  rule_version INTEGER NOT NULL DEFAULT 0,
  rule_name TEXT NOT NULL DEFAULT '',
  snapshot JSONB NOT NULL,
  action TEXT NOT NULL,
  actor_username TEXT NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  superseded_at TIMESTAMPTZ NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_rule_timeline_current_from
  ON kpi_rule_timeline (effective_from) WHERE superseded_at IS NULL AND effective_from IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_kpi_rule_timeline_current_baseline
  ON kpi_rule_timeline ((1)) WHERE superseded_at IS NULL AND effective_from IS NULL;
`;

const down = `
DROP TABLE IF EXISTS kpi_rule_timeline;
`;

export const migration019: MigrationFile = {
  version: 19,
  name: 'kpi_rule_timeline',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
