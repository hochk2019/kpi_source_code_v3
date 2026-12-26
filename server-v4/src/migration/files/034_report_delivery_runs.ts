/**
 * Migration 034: nhật ký gửi báo cáo KPI qua email (spec report-email-delivery).
 * Unique (schedule_id, period_key) chống gửi trùng cùng một kỳ. Không lưu mật khẩu hay nội dung tệp.
 * Báo cáo không đọc bảng này nên nó nằm trong NON_REPORTING_TABLES của pgWriteVersion.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE TABLE IF NOT EXISTS report_delivery_runs (
  id TEXT PRIMARY KEY,
  schedule_id TEXT NOT NULL,
  period_key TEXT NOT NULL,
  recipients JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  error TEXT NULL,
  attachment_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (schedule_id, period_key)
);
CREATE INDEX IF NOT EXISTS idx_report_delivery_runs_created ON report_delivery_runs (created_at DESC);
`;

const down = `
DROP TABLE IF EXISTS report_delivery_runs;
`;

export const migration034: MigrationFile = {
  version: 34,
  name: 'report_delivery_runs',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
