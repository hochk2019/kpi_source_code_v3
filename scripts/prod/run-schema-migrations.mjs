#!/usr/bin/env node
// Áp toàn bộ migration server-v4 lên PostgreSQL bản chính thức (tài khoản quản trị, qua cổng 127.0.0.1).
// Cần build máy chủ trước (pnpm run build:server-v4). Không in bí mật.
// Dùng: node scripts/prod/run-schema-migrations.mjs [--env .env.prod.local]
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const envFile = path.resolve(root, args.includes('--env') ? args[args.indexOf('--env') + 1] : '.env.prod.local');

export function loadEnvFile(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

const env = loadEnvFile(envFile);
const { createMigrationEngine, createPostgresMigrationAdapter } = await import(new URL('../../dist/server-v4/migration/migrationEngine.js', import.meta.url));
const { allMigrations } = await import(new URL('../../dist/server-v4/migration/files/index.js', import.meta.url));

const pool = new pg.Pool({
  host: '127.0.0.1',
  port: Number(env.KPI_PROD_PG_HOST_PORT || 25434),
  database: env.KPI_PROD_PG_DB,
  user: env.KPI_PROD_PG_SUPERUSER,
  password: env.KPI_PROD_PG_SUPERPASS,
});
try {
  const adapter = createPostgresMigrationAdapter(pool);
  const engine = createMigrationEngine(adapter, allMigrations);
  const applied = await engine.applyPending();
  const all = await adapter.getAppliedMigrations();
  console.log(`Đã áp ${applied.length} migration mới; tổng đã áp ${all.length}/${allMigrations.length}.`);
  if (all.length !== allMigrations.length) process.exitCode = 1;
  // Kho ghi của v4 tự bổ sung cột/chỉ mục khi khởi động (CREATE/ALTER ... IF NOT EXISTS) nên phải là chủ bảng:
  // giao bảng, dãy số và view của schema public cho tài khoản chạy ứng dụng (hàm trigger vẫn thuộc quản trị).
  const moved = await pool.query(
    `DO $$
     DECLARE r record;
     BEGIN
       FOR r IN SELECT c.relname, c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                WHERE n.nspname = 'public' AND c.relkind IN ('r', 'v', 'S') AND pg_get_userbyid(c.relowner) <> $q$${env.KPI_PROD_PG_RUNTIME_USER}$q$
                  -- Dãy số gắn với cột của bảng đổi chủ theo bảng, không đổi riêng được.
                  AND NOT (c.relkind = 'S' AND EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype IN ('a', 'i')))
                ORDER BY c.relkind = 'S'
       LOOP
         IF r.relkind = 'v' THEN
           EXECUTE format('ALTER VIEW public.%I OWNER TO %I', r.relname, $q$${env.KPI_PROD_PG_RUNTIME_USER}$q$);
         ELSIF r.relkind = 'S' THEN
           EXECUTE format('ALTER SEQUENCE public.%I OWNER TO %I', r.relname, $q$${env.KPI_PROD_PG_RUNTIME_USER}$q$);
         ELSE
           EXECUTE format('ALTER TABLE public.%I OWNER TO %I', r.relname, $q$${env.KPI_PROD_PG_RUNTIME_USER}$q$);
         END IF;
       END LOOP;
     END $$;`,
  );
  void moved;
  const owners = await pool.query(
    "SELECT pg_get_userbyid(c.relowner) AS owner, COUNT(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r','v','S') GROUP BY 1",
  );
  console.log('Chủ sở hữu bảng/dãy số/view sau khi giao:', owners.rows.map((row) => `${row.owner === env.KPI_PROD_PG_RUNTIME_USER ? 'tài khoản ứng dụng' : 'khác'}=${row.n}`).join(', '));
} finally {
  await pool.end();
}
