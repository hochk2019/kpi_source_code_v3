import Database from 'better-sqlite3';
import {
  ensureSqliteKvStore,
  writeRuleCollectionSnapshot,
} from '@kpi/backend-shared/persistence';
import { createDefaultKpiRuleCollection, type KpiRuleCollection } from './kpiRuleDefaults.js';
import { KpiRulesHttpError } from './kpiRulesService.js';
import {
  cloneKpiRuleCollection,
  type KpiRulesStore,
  type KpiRulesUnitOfWork,
  type StoredRuleCollection,
} from './kpiRulesStore.js';

const LEGACY_RULES_KEY = 'kpi_rules_v2';

export class SqliteKpiRulesStore implements KpiRulesStore {
  constructor(private readonly dbFile: string) {}

  async writeRuleCollection(collection: KpiRuleCollection): Promise<KpiRuleCollection> {
    const normalized = cloneKpiRuleCollection(collection);

    return this.withDatabase((database) => {
      writeRuleCollectionSnapshot(database, normalized, {
        updatedAt: new Date().toISOString(),
      });
      this.ensureKvStore(database);
      database
        .prepare(
          'INSERT INTO kv_store (key, value) VALUES (?, ?) ' +
            'ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        )
        .run(LEGACY_RULES_KEY, JSON.stringify(normalized));

      return cloneKpiRuleCollection(normalized);
    });
  }

  // Chế độ dự phòng: áp các thao tác trên bản sao trong bộ nhớ rồi ghi một lần ở cuối; lỗi giữa chừng thì không ghi gì.
  // Không lưu lịch sử phiên bản (không có `listHistory`, route lịch sử trả 501).
  async runInTransaction<T>(work: (uow: KpiRulesUnitOfWork) => Promise<T>): Promise<T> {
    const clone = <V>(value: V): V => JSON.parse(JSON.stringify(value)) as V;
    const current = this.readStoredCollection();
    let draft = clone(current);
    const uow: KpiRulesUnitOfWork = {
      collection: current,
      async insertRuleSet(ruleSet) {
        if (draft.sets.some((entry) => entry.id === ruleSet.id)) {
          throw new KpiRulesHttpError(409, 'rule_set_exists', 'Mã bộ quy tắc đã tồn tại. Vui lòng tải lại trang.');
        }
        draft.sets.push(clone(ruleSet));
      },
      async updateRuleSet(ruleSet) {
        draft.sets = draft.sets.map((entry) => (entry.id === ruleSet.id ? clone(ruleSet) : entry));
      },
      async deleteRuleSet(ruleId) {
        draft.sets = draft.sets.filter((entry) => entry.id !== ruleId);
      },
      async setActive(ruleId) {
        draft.activeId = ruleId;
      },
      async replaceAll(next) {
        draft = clone(next);
      },
      async appendHistory() {},
      // Chế độ dự phòng không có bảng lịch áp dụng: đọc luôn rỗng, ghi bỏ qua (điểm vẫn theo bộ đang áp dụng).
      async readTimeline() {
        return [];
      },
      async appendTimelineEntry() {},
      async readCollection() {
        return { ...clone(draft), timeline: [] };
      },
    };

    const result = await work(uow);
    await this.writeRuleCollection(draft as unknown as KpiRuleCollection);
    return result;
  }

  private readStoredCollection(): StoredRuleCollection {
    const stored = this.withDatabase((database) => {
      this.ensureKvStore(database);
      const row = database.prepare('SELECT value FROM kv_store WHERE key = ?').get(LEGACY_RULES_KEY) as { value?: string } | undefined;
      try {
        return row?.value ? (JSON.parse(row.value) as StoredRuleCollection) : null;
      } catch {
        return null;
      }
    });
    return stored && Array.isArray(stored.sets) && stored.sets.length > 0
      ? stored
      : (createDefaultKpiRuleCollection() as unknown as StoredRuleCollection);
  }

  private ensureKvStore(database: Database): void {
    ensureSqliteKvStore(database);
  }

  private withDatabase<T>(work: (database: Database) => T): T {
    const database = new Database(this.dbFile);

    try {
      return work(database);
    } finally {
      database.close();
    }
  }
}
