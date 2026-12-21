#!/usr/bin/env node
// Chuyển dữ liệu v3 (kho khoá–giá trị SQLite) sang PostgreSQL bản chính thức v4.
// Nguồn: bản SAO của server/data/storage.sqlite v3 (chỉ đọc) + danh sách Tổ đội thật trên máy thử (chỉ SELECT).
// Đích: PG bản chính thức (đã áp migration, còn rỗng). Ghi qua các kho ghi của chính v4 (dist/server-v4).
// Không in bí mật. Mặc định chỉ chạy thử (đếm + kiểm); thêm --apply để ghi.
// Dùng: node scripts/migrate-v3/run.mjs --source .tmp/v3-data/storage.sqlite [--apply]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';
import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import {
  buildProductionRoster,
  createNameResolver,
  mapAccount,
  mapAdjustment,
  mapDeclarationHistory,
  mapDeclarationOverrides,
  mapMstHistoryEntry,
  mapMstRow,
  normalizeMstPeriods,
} from './mapping.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const APPLY = args.includes('--apply');
const SOURCE = path.resolve(root, arg('--source', '.tmp/v3-data/storage.sqlite'));
const ROSTER_ENV = path.resolve(root, arg('--roster-env', '.env.cutover.local'));
const TARGET_ENV = path.resolve(root, arg('--target-env', '.env.prod.local'));
const ACTOR = 'migration-v3';
const BATCH = 1000;

const loadEnv = (file) => {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
};
const dist = (rel) => import(new URL(`../../dist/server-v4/${rel}`, import.meta.url));
const log = (...parts) => console.log(...parts);

const { mapImportedDeclaration } = await dist('modules/declarations/declarationsImportService.js');
const { PostgresDeclarationsStore } = await dist('modules/declarations/postgresDeclarationsStore.js');
const { PostgresMstAssignmentsStore } = await dist('modules/mst-assignments/postgresMstAssignmentsStore.js');
const { mstRowSchema } = await dist('modules/mst-assignments/mstAssignmentSchemas.js');
const { PostgresHqAgenciesStore } = await dist('modules/hq-agencies/postgresHqAgenciesStore.js');
const { buildHqBindingDocument } = await dist('modules/hq-agencies/hqAgenciesStore.js');
const { PostgresKpiAdjustmentsStore } = await dist('modules/kpi-adjustments/postgresKpiAdjustmentsStore.js');
const { PostgresKpiRulesStore } = await dist('modules/kpi-rules/postgresKpiRulesStore.js');
const { PostgresAuthStore } = await dist('modules/auth/postgresAuthStore.js');

// ---------- Nguồn v3 ----------
const sqlite = new Database(SOURCE, { readonly: true, fileMustExist: true });
const kv = (key) => {
  const row = sqlite.prepare('SELECT value FROM kv_store WHERE key = ?').get(key);
  return row ? JSON.parse(row.value) : null;
};
const v3 = {
  declarations: kv('decl_rows_v1') || [],
  declHistory: kv('decl_history_v1'),
  mstRows: kv('mst_rows_v2') || [],
  mstHistory: kv('mst_history_v1') || [],
  adjustments: kv('kpi_adjustments_v1') || [],
  adjustmentSettings: kv('kpi_adjustment_settings_v1'),
  users: kv('kpi_users_v1') || [],
  rules: kv('kpi_rules_v2'),
  hqAgencies: kv('hq_agencies_v1') || [],
  coConfig: kv('co_tax_code_config_v1'),
  alertConfig: kv('decl_alert_config_v1'),
};
sqlite.close();

// ---------- Danh sách Tổ đội thật + cấu hình v4 trên máy thử (chỉ đọc) ----------
const rosterEnv = loadEnv(ROSTER_ENV);
const testPool = new pg.Pool({
  host: rosterEnv.KPI_CUTOVER_PG_HOST, port: Number(rosterEnv.KPI_CUTOVER_PG_PORT), database: rosterEnv.KPI_CUTOVER_PG_DB,
  user: rosterEnv.KPI_CUTOVER_PG_SUPERUSER, password: rosterEnv.KPI_CUTOVER_PG_SUPERPASS,
});
const testTeams = (await testPool.query(
  'SELECT id, legacy_team_id, name, kind, sort_order, active, lead_member_key FROM teams ORDER BY sort_order',
)).rows.map((row) => ({ id: row.id, legacyTeamId: row.legacy_team_id, name: row.name, kind: row.kind, sortOrder: row.sort_order, active: row.active, leadMemberKey: row.lead_member_key }));
const testMembers = (await testPool.query(
  'SELECT id, team_id, legacy_member_id, full_name, aliases, left_on::text AS left_on, active, sort_order, notes FROM team_members ORDER BY sort_order',
)).rows.map((row) => ({ id: row.id, teamId: row.team_id, legacyMemberId: row.legacy_member_id, fullName: row.full_name, aliases: row.aliases || [], leftOn: row.left_on, active: row.active, sortOrder: row.sort_order, notes: row.notes || '' }));
const testEcusConfig = (await testPool.query("SELECT document FROM config_documents WHERE config_key = 'ecus_sync_config_v1'")).rows[0]?.document || null;
const testAgencies = (await testPool.query('SELECT tax_code, full_name, short_name, label, label_normalized FROM customs_agencies')).rows;
await testPool.end();

const roster = buildProductionRoster({ testTeams, testMembers });
for (const member of roster.members) if (!member.id) member.id = crypto.randomUUID();
const resolveName = createNameResolver(roster.members);

// ---------- Chuẩn bị (thuần, cả khi chạy thử) ----------
const declarations = [];
const declarationIdByKey = new Map();
let mapFailed = 0;
for (const row of v3.declarations) {
  const mapped = mapImportedDeclaration({ ...row, so_tk: row.so_tk_full || row.so_tk });
  if (!mapped) {
    mapFailed += 1;
    continue;
  }
  const { overrides, review, deleted } = mapDeclarationOverrides(row, { resolveName });
  const nextRecord = { ...mapped, ...overrides };
  declarations.push({ key: mapped.key, id: mapped.declaration_id, nextRecord, review, deleted, date: mapped.date });
  declarationIdByKey.set(mapped.key, mapped.declaration_id);
}
const mstPeriods = normalizeMstPeriods(v3.mstRows.map((row) => mapMstRow(row, { resolveName })));
const mstChanges = mstPeriods.rows.map((row) => ({ op: 'create', row: mstRowSchema.parse(row) }));
const mstKeyRemap = new Map(mstPeriods.adjusted.map((entry) => [`${entry.mst}__${entry.from}__${entry.to}`, `${entry.mst}__${entry.from}__${entry.newTo}`]));
const adjustments = v3.adjustments.map((slip) => mapAdjustment(slip, { resolveName }));
const accounts = v3.users.map((user) => mapAccount(user, { resolveName, members: roster.members, teams: roster.teams }));
const declEvents = mapDeclarationHistory(v3.declHistory, { resolveName });
const mstEvents = v3.mstHistory.map((entry) => mapMstHistoryEntry(entry, { resolveName }));

const plan = {
  source: { declarations: v3.declarations.length, mstRows: v3.mstRows.length, adjustments: v3.adjustments.length, users: v3.users.length, hqAgencies: v3.hqAgencies.length, declHistory: declEvents.length, mstHistory: mstEvents.length },
  roster: { teams: roster.teams.map((team) => team.name), members: roster.members.length, warnings: roster.warnings },
  declarations: { mapped: declarations.length, mapFailed, reviewed: declarations.filter((d) => d.review).length, deleted: declarations.filter((d) => d.deleted).length, uniqueKeys: declarationIdByKey.size },
  unknownNames: Object.fromEntries(resolveName.unknown),
  mstPeriodsShortened: { count: mstPeriods.adjusted.length, sample: mstPeriods.adjusted.slice(0, 5) },
  mstDuplicateKeys: (() => {
    const seen = new Map();
    for (const change of mstChanges) {
      const key = `${change.row.mst}__${change.row.effective_from}__${change.row.effective_to}`;
      seen.set(key, (seen.get(key) || 0) + 1);
    }
    return [...seen.entries()].filter(([, n]) => n > 1).map(([key]) => key);
  })(),
};
log(JSON.stringify(plan, null, 2));
if (declarationIdByKey.size !== declarations.length) throw new Error('Trùng khoá tờ khai sau ánh xạ — dừng.');
if (!APPLY) {
  log('Chạy thử xong (không ghi). Thêm --apply để ghi vào PG bản chính thức.');
  process.exit(0);
}

// ---------- Ghi vào đích ----------
const targetEnv = loadEnv(TARGET_ENV);
const pool = new pg.Pool({
  host: '127.0.0.1', port: Number(targetEnv.KPI_PROD_PG_HOST_PORT || 25434), database: targetEnv.KPI_PROD_PG_DB,
  user: targetEnv.KPI_PROD_PG_RUNTIME_USER, password: targetEnv.KPI_PROD_PG_RUNTIME_PASS, max: 4,
});
const one = async (sql, params = []) => (await pool.query(sql, params)).rows[0];
const count = async (table) => Number((await one(`SELECT COUNT(*)::int AS n FROM ${table}`)).n);

for (const table of ['declarations', 'kpi_adjustments', 'mst_assignments', 'teams', 'team_members']) {
  if ((await count(table)) > 0) throw new Error(`Bảng ${table} ở đích không rỗng — dừng để tránh nhập trùng.`);
}
const now = new Date().toISOString();

// 1. Tổ đội (một giao dịch trên cùng một kết nối)
const client = await pool.connect();
await client.query('BEGIN');
try {
  for (const team of roster.teams) {
    await client.query(
      "INSERT INTO teams (id, snapshot_key, legacy_team_id, name, sort_order, active, lead_member_key, kind) VALUES ($1, 'active', $2, $3, $4, $5, $6, $7)",
      [team.id, team.legacyTeamId, team.name, team.sortOrder, team.active, team.leadMemberKey || '', team.kind || 'team'],
    );
  }
  for (const member of roster.members) {
    await client.query(
      "INSERT INTO team_members (id, team_id, snapshot_key, legacy_member_id, full_name, notes, sort_order, active, aliases, left_on) VALUES ($1, $2, 'active', $3, $4, $5, $6, $7, $8::jsonb, $9::date)",
      [member.id, member.teamId, member.legacyMemberId, member.fullName, member.notes || '', member.sortOrder, member.active, JSON.stringify(member.aliases), member.leftOn || null],
    );
  }
  const idByLegacy = new Map(roster.members.map((member) => [member.legacyMemberId, member.id]));
  for (const period of roster.memberships) {
    const upper = period.to ? new Date(Date.parse(`${period.to}T00:00:00Z`) + 86400000).toISOString().slice(0, 10) : null;
    await client.query('INSERT INTO team_memberships (member_id, team_id, valid_during) VALUES ($1, $2, daterange($3::date, $4::date))', [idByLegacy.get(period.legacyMemberId), period.teamId, period.from, upper]);
  }
  await client.query("INSERT INTO team_events (event_type, payload, actor_username) VALUES ('roster_imported', $1::jsonb, $2)", [JSON.stringify({ source: 'v3 + danh sách máy thử', members: roster.members.length }), ACTOR]);
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
}
log('1. Tổ đội:', roster.teams.length, 'tổ,', roster.members.length, 'người');

// 2. Tài khoản (giữ nguyên mật khẩu bcrypt của v3)
await new PostgresAuthStore(pool).saveAccounts(accounts);
log('2. Tài khoản:', await count('auth_accounts'));

// 3. Quy tắc KPI v3 + mốc gốc trong lịch quy tắc (áp cho mọi ngày như v3)
const rulesStore = new PostgresKpiRulesStore(pool);
await rulesStore.writeRuleCollection(v3.rules);
await rulesStore.runInTransaction(async (uow) => {
  const collection = await uow.readCollection();
  const active = collection.sets.find((set) => set.id === collection.activeId);
  await uow.appendTimelineEntry({
    effectiveFrom: null, ruleSetId: active.id, ruleVersion: typeof active.version === 'number' ? active.version : 0,
    ruleName: active.name, action: 'baseline', actor: ACTOR, rules: active,
  }, []);
});
log('3. Quy tắc KPI:', await count('kpi_rule_sets'), 'bộ,', await count('kpi_rule_timeline'), 'mốc');

// 4. Cấu hình
const adjustmentsStore = new PostgresKpiAdjustmentsStore(pool);
if (v3.adjustmentSettings) await adjustmentsStore.writeSettings(v3.adjustmentSettings);
const upsertConfig = (key, document) => pool.query(
  'INSERT INTO config_documents (config_key, document, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (config_key) DO UPDATE SET document = EXCLUDED.document, updated_at = now()',
  [key, JSON.stringify(document)],
);
if (v3.coConfig) await upsertConfig('co_tax_code_config_v1', v3.coConfig);
if (v3.alertConfig) await upsertConfig('decl_alert_config_v1', v3.alertConfig);
if (testEcusConfig) await upsertConfig('ecus_sync_config_v1', testEcusConfig);
log('4. Cấu hình: điểm cộng trừ, C/O, cảnh báo tờ khai, kết nối ECUS');

// 5. Đại lý hải quan
const hqStore = new PostgresHqAgenciesStore(pool);
let hqCount = 0;
for (const row of v3.hqAgencies) {
  const doc = buildHqBindingDocument({ ...row, updatedBy: ACTOR });
  if (!doc) continue;
  await hqStore.upsertBinding(doc, []);
  hqCount += 1;
}
// Migration 017 tạo danh mục từ các tên đang gán, nhưng chạy TRƯỚC khi có bảng gán: làm lại bước đó tại đây
// (không thì các đại lý v3 không hiện ở tab Đại lý HQ và không chọn được khi gán MST — spec agency-machine-triage F1).
const seeded = await pool.query(
  "INSERT INTO customs_agencies (short_name, label, label_normalized, updated_by) " +
  "SELECT MIN(agent_name), MIN(agent_name), agent_name_normalized, $1 FROM tax_code_agency_binding_agents " +
  "WHERE agent_name_normalized <> '' GROUP BY agent_name_normalized ON CONFLICT (label_normalized) DO NOTHING",
  [ACTOR],
);
log('   danh mục đại lý tạo từ tên đang gán:', seeded.rowCount);
for (const agency of testAgencies) {
  await pool.query(
    "INSERT INTO customs_agencies (tax_code, full_name, short_name, label, label_normalized, updated_by) VALUES ($1, $2, $3, $4, $5, $6) " +
    "ON CONFLICT (label_normalized) DO UPDATE SET tax_code = EXCLUDED.tax_code, full_name = EXCLUDED.full_name, short_name = EXCLUDED.short_name, label = EXCLUDED.label",
    [agency.tax_code, agency.full_name, agency.short_name, agency.label, agency.label_normalized, ACTOR],
  );
}
log('5. Đại lý hải quan:', hqCount, 'MST gắn đại lý,', testAgencies.length, 'đại lý trong danh mục');

// 6. Phân công MST + lịch sử v3
const mstResult = await new PostgresMstAssignmentsStore(pool).applyChanges({ changes: mstChanges, actor: ACTOR, now });
const mstRows = (await pool.query(
  "SELECT id, tax_code, COALESCE(lower(valid_during)::text, '') AS f, COALESCE((upper(valid_during) - 1)::text, '') AS t FROM mst_assignments",
)).rows;
const assignmentByRowKey = new Map(mstRows.map((row) => [`${row.tax_code}__${row.f}__${row.t}`, row.id]));
let mstEventCount = 0;
for (const event of mstEvents) {
  await pool.query(
    'INSERT INTO mst_assignment_events (assignment_id, event_type, payload, actor_username, occurred_at, tax_code) VALUES ($1, $2, $3::jsonb, $4, $5::timestamptz, $6)',
    [assignmentByRowKey.get(mstKeyRemap.get(event.rowKey) || event.rowKey) || '', event.eventType, JSON.stringify(event.payload), event.actor, event.occurredAt || now, event.taxCode],
  );
  mstEventCount += 1;
}
log('6. Phân công MST:', mstResult.created, 'dòng,', mstEventCount, 'sự kiện lịch sử v3');

// 7. Tờ khai
const declarationsStore = new PostgresDeclarationsStore(pool);
const dates = declarations.map((entry) => entry.date).sort();
for (let index = 0; index < declarations.length; index += BATCH) {
  const batch = declarations.slice(index, index + BATCH);
  await declarationsStore.commitImportedDeclarations({
    entries: batch.map((entry) => ({ kind: 'insert', key: entry.key, current: null, nextRecord: entry.nextRecord, changedFields: [] })),
    actor: ACTOR, reason: ACTOR, runAt: now, range: { from: dates[0], to: dates[dates.length - 1] },
  });
  process.stdout.write(`\r7. Tờ khai: ${Math.min(index + BATCH, declarations.length)}/${declarations.length}`);
}
process.stdout.write('\n');
const reviewed = declarations.filter((entry) => entry.review);
await pool.query(
  'UPDATE declarations d SET reviewed = true, reviewed_at = v.at::timestamptz, reviewed_by = v.by FROM unnest($1::text[], $2::text[], $3::text[]) AS v(id, at, by) WHERE d.id = v.id',
  [reviewed.map((entry) => entry.id), reviewed.map((entry) => entry.review.reviewedAt), reviewed.map((entry) => entry.review.reviewedBy)],
);
const deleted = declarations.filter((entry) => entry.deleted);
for (const entry of deleted) {
  await pool.query('UPDATE declarations SET deleted_at = $2::timestamptz WHERE id = $1', [entry.id, entry.deleted.at]);
  await pool.query(
    "INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at) VALUES ($1, 'delete.soft', $2::jsonb, $3, $4::timestamptz)",
    [entry.id, JSON.stringify({ key: entry.key, reason: 'Đã xoá ở v3', source: 'v3' }), entry.deleted.by, entry.deleted.at],
  );
}
let declEventCount = 0;
for (const event of declEvents) {
  const id = declarationIdByKey.get(event.key);
  if (!id) continue;
  await pool.query(
    "INSERT INTO declaration_events (declaration_id, event_type, payload, actor_username, occurred_at) VALUES ($1, 'manual_patch', $2::jsonb, $3, $4::timestamptz)",
    [id, JSON.stringify(event.payload), event.actor, event.occurredAt || now],
  );
  declEventCount += 1;
}
log('   đã rà soát:', reviewed.length, '· đã xoá:', deleted.length, '· sự kiện sửa tay v3:', declEventCount);

// 8. Phiếu điểm
for (const record of adjustments) await adjustmentsStore.createAdjustment(record);
log('8. Phiếu điểm:', await count('kpi_adjustments'));

// ---------- Đối soát ----------
const target = {
  declarations: await count('declarations'),
  declarationsLive: Number((await one('SELECT COUNT(*)::int AS n FROM declarations WHERE deleted_at IS NULL')).n),
  reviewed: Number((await one('SELECT COUNT(*)::int AS n FROM declarations WHERE reviewed')).n),
  mstAssignments: await count('mst_assignments'),
  adjustments: await count('kpi_adjustments'),
  accounts: await count('auth_accounts'),
  teams: await count('teams'),
  members: await count('team_members'),
  hqBindings: await count('tax_code_agency_bindings'),
};
await pool.end();
const checks = {
  declarations: target.declarations === declarations.length,
  declarationsLive: target.declarationsLive === declarations.length - deleted.length,
  reviewed: target.reviewed === reviewed.length,
  mstAssignments: target.mstAssignments === v3.mstRows.length,
  adjustments: target.adjustments === v3.adjustments.length,
};
const report = { at: now, plan, target, checks, ok: Object.values(checks).every(Boolean) };
fs.mkdirSync(path.join(root, '.prod'), { recursive: true });
const reportFile = path.join(root, '.prod', `migration-report-${now.replace(/[:.]/g, '-')}.json`);
fs.writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
log('Đối soát:', JSON.stringify({ target, checks }));
log('Báo cáo:', path.relative(root, reportFile));
if (!report.ok) process.exitCode = 1;
