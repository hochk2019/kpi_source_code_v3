/**
 * Migration 032: sửa tên công ty lỗi chữ hoa trộn từ ECUS ("CôNG TY" → "CÔNG TY") đã lưu
 * (spec agency-machine-triage F7, T5). Cùng quy tắc với packages/domain/src/companyNameCase.js:
 * tên có chữ hoa ASCII mà không có chữ thường ASCII nào thì viết hoa toàn bộ. Chỉ sửa dòng thay đổi.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
CREATE OR REPLACE FUNCTION kpi_fix_mixed_upper_case(value TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE
    WHEN value ~ '[ABCDEFGHIJKLMNOPQRSTUVWXYZ]' AND value !~ '[abcdefghijklmnopqrstuvwxyz]' THEN upper(value)
    ELSE value
  END
$fn$;

UPDATE declarations SET company_name = kpi_fix_mixed_upper_case(company_name)
WHERE company_name IS DISTINCT FROM kpi_fix_mixed_upper_case(company_name);

UPDATE mst_assignments SET company_name = kpi_fix_mixed_upper_case(company_name)
WHERE company_name IS DISTINCT FROM kpi_fix_mixed_upper_case(company_name);

UPDATE tax_code_agency_bindings SET company_name = kpi_fix_mixed_upper_case(company_name)
WHERE company_name IS DISTINCT FROM kpi_fix_mixed_upper_case(company_name);

DROP FUNCTION IF EXISTS kpi_fix_mixed_upper_case(TEXT);
`;

// Không hoàn tác được: tên cũ là dữ liệu lỗi, không lưu lại.
const down = `
SELECT 1;
`;

export const migration032: MigrationFile = {
  version: 32,
  name: 'company_name_case',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
