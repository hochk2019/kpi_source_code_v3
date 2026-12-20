#!/usr/bin/env node
// Chép cấu hình "máy ECUS → nhân viên" Lan dựng trên máy thử sang bản chính thức (chạy sau run.mjs):
// danh mục máy (ecus_machines), người dùng máy theo giai đoạn (ecus_machine_owners, bỏ nhân viên giả),
// chế độ tách người mở tờ khai theo MST (mst_operator_modes). Chỉ SELECT ở máy thử; đích phải chưa có các dòng này.
// Dùng: node scripts/migrate-v3/copy-ecus-machines.mjs
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { FAKE_STAFF, foldName } from './mapping.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const loadEnv = (file) => {
  const out = {};
  for (const line of fs.readFileSync(path.join(root, file), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
};
const testEnv = loadEnv('.env.cutover.local');
const prodEnv = loadEnv('.env.prod.local');
const test = new pg.Pool({ host: testEnv.KPI_CUTOVER_PG_HOST, port: Number(testEnv.KPI_CUTOVER_PG_PORT), database: testEnv.KPI_CUTOVER_PG_DB, user: testEnv.KPI_CUTOVER_PG_SUPERUSER, password: testEnv.KPI_CUTOVER_PG_SUPERPASS });
const prod = new pg.Pool({ host: '127.0.0.1', port: Number(prodEnv.KPI_PROD_PG_HOST_PORT), database: prodEnv.KPI_PROD_PG_DB, user: prodEnv.KPI_PROD_PG_RUNTIME_USER, password: prodEnv.KPI_PROD_PG_RUNTIME_PASS });

const fakes = new Set(FAKE_STAFF.map(foldName));
const machines = (await test.query('SELECT pc_name, kind, note, created_at, updated_at, updated_by FROM ecus_machines')).rows;
const owners = (await test.query('SELECT pc_name, staff_name, effective_from::text AS f, effective_to::text AS t, created_at FROM ecus_machine_owners')).rows
  .filter((row) => !fakes.has(foldName(row.staff_name)));
const modes = (await test.query('SELECT tax_code, mode, updated_at, updated_by FROM mst_operator_modes')).rows;
const staffNames = new Set((await prod.query('SELECT full_name FROM team_members')).rows.map((row) => foldName(row.full_name)));
await test.end();

const existing = Number((await prod.query('SELECT COUNT(*)::int AS n FROM ecus_machine_owners')).rows[0].n);
if (existing > 0) throw new Error('Bản chính thức đã có người dùng máy ECUS — dừng để tránh chép trùng.');
const client = await prod.connect();
try {
  await client.query('BEGIN');
  for (const row of machines) {
    await client.query(
      'INSERT INTO ecus_machines (pc_name, kind, note, created_at, updated_at, updated_by) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (pc_name) DO UPDATE SET kind = EXCLUDED.kind, note = EXCLUDED.note, updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by',
      [row.pc_name, row.kind, row.note, row.created_at, row.updated_at, row.updated_by],
    );
  }
  for (const row of owners) {
    await client.query('INSERT INTO ecus_machine_owners (pc_name, staff_name, effective_from, effective_to, created_at) VALUES ($1, $2, $3::timestamptz, $4::timestamptz, $5)', [row.pc_name, row.staff_name, row.f, row.t, row.created_at]);
  }
  for (const row of modes) {
    await client.query('INSERT INTO mst_operator_modes (tax_code, mode, updated_at, updated_by) VALUES ($1, $2, $3, $4) ON CONFLICT (tax_code) DO NOTHING', [row.tax_code, row.mode, row.updated_at, row.updated_by]);
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
}
await prod.end();
const unknownOwners = owners.filter((row) => !staffNames.has(foldName(row.staff_name))).map((row) => row.staff_name);
console.log(`Đã chép ${machines.length} máy, ${owners.length} người dùng máy, ${modes.length} chế độ MST.${unknownOwners.length ? ` Người dùng máy không có trong Tổ đội: ${unknownOwners.join(', ')}` : ''}`);
