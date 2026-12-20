#!/usr/bin/env node
// Lấy mật khẩu SQL Server ECUS từ cấu hình v3 (bản sao, chỉ đọc), mã hoá bằng khoá cấu hình của bản chính thức
// rồi gắn vào kết nối mặc định trong PG bản chính thức. Không in mật khẩu.
// Dùng: node scripts/migrate-v3/apply-ecus-password.mjs [--source .tmp/v3-data/storage.sqlite]
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const source = path.resolve(root, args.includes('--source') ? args[args.indexOf('--source') + 1] : '.tmp/v3-data/storage.sqlite');
process.env.KPI_CONFIG_ENCRYPTION_KEY_FILE = path.join(root, '.prod', 'secrets', 'config-encryption.key');
const { sealSecret } = await import(new URL('../../dist/server-v4/config/secretBox.js', import.meta.url));

const sqlite = new Database(source, { readonly: true, fileMustExist: true });
const v3 = JSON.parse(sqlite.prepare("SELECT value FROM kv_store WHERE key = 'ecus_sync_config_v1'").get().value);
sqlite.close();
const password = String(v3?.connection?.password ?? '');
if (!password) throw new Error('Cấu hình ECUS của v3 không có mật khẩu.');

const env = {};
for (const line of fs.readFileSync(path.join(root, '.env.prod.local'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (match) env[match[1]] = match[2];
}
const pool = new pg.Pool({ host: '127.0.0.1', port: Number(env.KPI_PROD_PG_HOST_PORT), database: env.KPI_PROD_PG_DB, user: env.KPI_PROD_PG_RUNTIME_USER, password: env.KPI_PROD_PG_RUNTIME_PASS });
const row = (await pool.query("SELECT document FROM config_documents WHERE config_key = 'ecus_sync_config_v1'")).rows[0];
if (!row) throw new Error('Bản chính thức chưa có cấu hình ECUS.');
const doc = row.document;
const sealed = sealSecret(password);
const sameTarget = (connection) => connection && connection.server === v3.connection.server && connection.user === v3.connection.user && connection.database === v3.connection.database;
let updated = 0;
if (sameTarget(doc.connection)) {
  doc.connection = { ...doc.connection, password: sealed, hasPassword: true };
  updated += 1;
}
doc.profiles = (doc.profiles || []).map((profile) => {
  if (!sameTarget(profile.connection)) return profile;
  updated += 1;
  return { ...profile, connection: { ...profile.connection, password: sealed, hasPassword: true } };
});
await pool.query("UPDATE config_documents SET document = $1::jsonb, updated_at = now() WHERE config_key = 'ecus_sync_config_v1'", [JSON.stringify(doc)]);
await pool.end();
console.log(`Đã gắn mật khẩu ECUS (đã mã hoá) cho ${updated} kết nối trùng máy chủ/CSDL/tài khoản của v3.`);
