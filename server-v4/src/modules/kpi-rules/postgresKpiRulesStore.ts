import { randomUUID } from 'node:crypto';

import type { Pool } from 'pg';

import { withPgTransaction, type PgTransactionClient } from '../../persistence/postgresTransaction.js';
import { createDefaultKpiRuleCollection, type KpiRuleCollection } from './kpiRuleDefaults.js';
import { KpiRulesHttpError } from './kpiRulesService.js';
import type {
  KpiRulesStore,
  KpiRulesUnitOfWork,
  RuleHistoryAction,
  RuleHistoryEntry,
  StoredRuleCollection,
  StoredRuleSet,
} from './kpiRulesStore.js';
import { buildRuleCollection, type KpiRuleSetRow } from './postgresKpiRulesAsyncReader.js';
import {
  INSERT_RULE_TIMELINE_SQL,
  SUPERSEDE_RULE_TIMELINE_SQL,
  parseSnapshot,
  readTimelineEntries,
  toIsoString,
} from './postgresKpiRuleTimeline.js';

type PoolLike = Pick<Pool, 'query'> & Partial<Pick<Pool, 'connect'>>;

type RuleHistoryRow = {
  id?: unknown;
  rule_key?: unknown;
  rule_version?: unknown;
  name?: unknown;
  action?: unknown;
  snapshot?: unknown;
  actor_username?: unknown;
  saved_at?: unknown;
};

// Bảng và cột do migration 007 và 014 tạo; store không chạy DDL lúc khởi động.
// Khóa giao dịch xếp hàng các lệnh ghi bộ quy tắc, tự nhả khi giao dịch kết thúc (KT-05).
const LOCK_RULE_SETS_SQL = "SELECT pg_advisory_xact_lock(hashtext('kpi_rule_sets'))";

const READ_RULE_SETS_SQL =
  'SELECT id::text AS id, version_no, rule_key, name, rules_jsonb, is_active, created_at, activated_at ' +
  'FROM kpi_rule_sets ORDER BY version_no ASC';

const INSERT_RULE_SET_AT_SQL =
  'INSERT INTO kpi_rule_sets (id, version_no, rule_key, name, rules_jsonb, is_active, created_at, activated_at) ' +
  'VALUES ($1::uuid, $2, $3, $4, $5::jsonb, $6::boolean, NOW(), CASE WHEN $6::boolean THEN NOW() ELSE NULL END)';

const INSERT_RULE_SET_SQL =
  'INSERT INTO kpi_rule_sets (id, version_no, rule_key, name, rules_jsonb, is_active, created_at) ' +
  'VALUES ($1::uuid, (SELECT COALESCE(MAX(version_no), 0) + 1 FROM kpi_rule_sets), $2, $3, $4::jsonb, FALSE, NOW())';

const UPDATE_RULE_SET_SQL = 'UPDATE kpi_rule_sets SET name = $2, rules_jsonb = $3::jsonb WHERE rule_key = $1';

const DELETE_RULE_SET_SQL = 'DELETE FROM kpi_rule_sets WHERE rule_key = $1';

const SET_ACTIVE_RULE_SET_SQL =
  'UPDATE kpi_rule_sets SET is_active = (rule_key = $1), ' +
  'activated_at = CASE WHEN rule_key = $1 THEN NOW() ELSE activated_at END ' +
  'WHERE is_active OR rule_key = $1';

const CLEAR_RULE_SETS_SQL = 'DELETE FROM kpi_rule_sets';

const INSERT_RULE_HISTORY_SQL =
  'INSERT INTO kpi_rule_set_history (rule_key, rule_version, name, action, snapshot, actor_username) ' +
  'VALUES ($1, $2, $3, $4, $5::jsonb, $6)';

const READ_RULE_HISTORY_SQL =
  'SELECT id::text AS id, rule_key, rule_version, name, action, snapshot, actor_username, saved_at ' +
  'FROM kpi_rule_set_history WHERE ($1::text IS NULL OR rule_key = $1) ' +
  'ORDER BY saved_at DESC, id DESC LIMIT $2';

export class PostgresKpiRulesStore implements KpiRulesStore {
  constructor(private readonly pool: PoolLike) {}

  /** Giữ cho tương thích: thay toàn bộ tập quy tắc, nay chạy trong một giao dịch. */
  async writeRuleCollection(collection: KpiRuleCollection): Promise<KpiRuleCollection> {
    const next = JSON.parse(JSON.stringify(collection)) as StoredRuleCollection;
    const stored = await this.runInTransaction(async (uow) => {
      await uow.replaceAll(next);
      return uow.readCollection();
    });
    return stored as unknown as KpiRuleCollection;
  }

  async runInTransaction<T>(work: (uow: KpiRulesUnitOfWork) => Promise<T>): Promise<T> {
    try {
      return await withPgTransaction(this.pool, async (client) => {
        await client.query(LOCK_RULE_SETS_SQL);
        let collection = await readCollection(client);
        if (!collection) {
          // Bảng rỗng: người dùng đang thấy bộ mặc định của máy chủ, nên lưu đúng bộ đó trước khi áp thay đổi.
          collection = createDefaultKpiRuleCollection() as unknown as StoredRuleCollection;
          await insertAll(client, collection);
        }
        return work(createUnitOfWork(client, collection));
      });
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === '23505') {
        throw new KpiRulesHttpError(409, 'rule_set_exists', 'Mã bộ quy tắc đã tồn tại. Vui lòng tải lại trang.');
      }
      throw error;
    }
  }

  async listHistory(query: { limit: number; ruleId?: string }): Promise<RuleHistoryEntry[]> {
    const result = await this.pool.query<RuleHistoryRow>(READ_RULE_HISTORY_SQL, [query.ruleId || null, query.limit]);
    return result.rows.map((row) => ({
      id: `${row.id ?? ''}`,
      ruleId: `${row.rule_key ?? ''}`,
      version: Number(row.rule_version) || 0,
      name: `${row.name ?? ''}`,
      action: `${row.action ?? 'save'}` as RuleHistoryAction,
      actor: `${row.actor_username ?? ''}`,
      savedAt: toIsoString(row.saved_at),
      rules: parseSnapshot(row.snapshot),
    }));
  }
}

function createUnitOfWork(client: PgTransactionClient, collection: StoredRuleCollection): KpiRulesUnitOfWork {
  return {
    collection,
    async insertRuleSet(ruleSet) {
      await client.query(INSERT_RULE_SET_SQL, [randomUUID(), ruleSet.id, ruleSet.name, JSON.stringify(ruleSet)]);
    },
    async updateRuleSet(ruleSet) {
      await client.query(UPDATE_RULE_SET_SQL, [ruleSet.id, ruleSet.name, JSON.stringify(ruleSet)]);
    },
    async deleteRuleSet(ruleId) {
      await client.query(DELETE_RULE_SET_SQL, [ruleId]);
    },
    async setActive(ruleId) {
      await client.query(SET_ACTIVE_RULE_SET_SQL, [ruleId]);
    },
    async replaceAll(next) {
      await client.query(CLEAR_RULE_SETS_SQL);
      await insertAll(client, next);
    },
    async appendHistory(entry) {
      await client.query(INSERT_RULE_HISTORY_SQL, [
        entry.ruleId,
        entry.version,
        entry.name,
        entry.action,
        JSON.stringify(entry.rules),
        entry.actor,
      ]);
    },
    async readTimeline() {
      return readTimelineEntries(client);
    },
    async appendTimelineEntry(entry, supersededIds) {
      if (supersededIds.length) {
        await client.query(SUPERSEDE_RULE_TIMELINE_SQL, [supersededIds]);
      }
      await client.query(INSERT_RULE_TIMELINE_SQL, [
        entry.effectiveFrom,
        entry.ruleSetId,
        entry.ruleVersion,
        entry.ruleName,
        JSON.stringify(entry.rules),
        entry.action,
        entry.actor,
      ]);
    },
    async readCollection() {
      const collection = await readCollection(client);
      if (!collection) {
        return { version: 2, activeId: '', sets: [], timeline: [] };
      }
      return { ...collection, timeline: await readTimelineEntries(client) };
    },
  };
}

// Tập mở đầu giao dịch chỉ cần các bộ quy tắc; lịch áp dụng đọc riêng qua readTimeline/readCollection của uow.
async function readCollection(client: PgTransactionClient): Promise<StoredRuleCollection | null> {
  const result = await client.query<KpiRuleSetRow>(READ_RULE_SETS_SQL);
  return buildRuleCollection(result.rows) as StoredRuleCollection | null;
}

async function insertAll(client: PgTransactionClient, collection: StoredRuleCollection): Promise<void> {
  for (const [index, ruleSet] of collection.sets.entries()) {
    await client.query(INSERT_RULE_SET_AT_SQL, [
      randomUUID(),
      index + 1,
      ruleSet.id,
      ruleSet.name,
      JSON.stringify(ruleSet),
      ruleSet.id === collection.activeId,
    ]);
  }
}


