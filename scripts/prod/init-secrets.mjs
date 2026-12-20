#!/usr/bin/env node
// Tạo bí mật cho bản chạy chính thức (một lần). Không in giá trị nào ra màn hình.
//   .env.prod.local                      — mật khẩu PostgreSQL, khoá ký xuất file, mật khẩu admin dự phòng.
//   .prod/secrets/config-encryption.key  — khoá mã hoá cấu hình (mật khẩu ECUS); dùng --copy-key-from <file>
//                                          để dùng chung khoá với máy thử khi chép cấu hình ECUS đã mã hoá.
// Dùng: node scripts/prod/init-secrets.mjs [--copy-key-from data/config-encryption.key]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const envPath = path.join(root, '.env.prod.local');
const keyPath = path.join(root, '.prod', 'secrets', 'config-encryption.key');
const args = process.argv.slice(2);
const copyFrom = args.includes('--copy-key-from') ? args[args.indexOf('--copy-key-from') + 1] : '';

const secret = (bytes = 24) => crypto.randomBytes(bytes).toString('base64url');

if (fs.existsSync(envPath)) {
  console.log('.env.prod.local đã có — giữ nguyên (xoá tay nếu muốn tạo lại).');
} else {
  const lines = [
    '# Bí mật bản chạy chính thức KPI v4 — KHÔNG commit, KHÔNG gửi đi.',
    'KPI_PROD_PG_DB=kpi_prod',
    'KPI_PROD_PG_SUPERUSER=kpi_admin',
    `KPI_PROD_PG_SUPERPASS=${secret()}`,
    'KPI_PROD_PG_RUNTIME_USER=kpi_app',
    `KPI_PROD_PG_RUNTIME_PASS=${secret()}`,
    'KPI_PROD_PG_HOST_PORT=25434',
    'KPI_PROD_HTTP_PORT=5000',
    'KPI_PROD_ECUS_SERVER_IP=192.168.1.37',
    `KPI_PROD_EXPORT_SIGNATURE_SECRET=${secret(32)}`,
    `KPI_PROD_SESSION_SECRET=${secret(32)}`,
    `KPI_PROD_BOOTSTRAP_ADMIN_PASS=${secret(12)}`,
    '',
  ];
  fs.writeFileSync(envPath, lines.join('\n'), { encoding: 'utf8', mode: 0o600 });
  console.log('Đã tạo .env.prod.local.');
}

fs.mkdirSync(path.dirname(keyPath), { recursive: true });
if (fs.existsSync(keyPath)) {
  console.log('Khoá mã hoá cấu hình đã có — giữ nguyên.');
} else if (copyFrom) {
  fs.copyFileSync(path.resolve(root, copyFrom), keyPath);
  console.log('Đã chép khoá mã hoá cấu hình từ', copyFrom);
} else {
  fs.writeFileSync(keyPath, `${crypto.randomBytes(32).toString('base64')}\n`, { encoding: 'utf8', mode: 0o600 });
  console.log('Đã tạo khoá mã hoá cấu hình mới.');
}
