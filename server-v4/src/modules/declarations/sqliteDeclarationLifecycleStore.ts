import Database from 'better-sqlite3';

import {
  applyDuplicateMarks,
  createEmptyDuplicateResult,
  DUPLICATE_REVIEW_MARKS_KEY,
  normalizeDuplicateReviewMarks,
  prepareDuplicateGroups,
  type PreparedDuplicateGroup,
} from './duplicateResolution.js';
import {
  type DeclarationLifecycleOutcome,
  type DeclarationLifecycleStore,
  type DeclarationLifecycleTarget,
  type DuplicateResolutionGroup,
  type DuplicateResolutionResult,
  type DuplicateReviewMarks,
} from './declarationLifecycleStore.js';
import {
  applyDeclarationPatch,
  cloneDeclarationRecord,
  createDeclarationRowKey,
  type DeclarationActor,
} from './declarationsStore.js';
import {
  hasCanonicalSqliteDeclarationRows,
  replaceCanonicalSqliteDeclarationRows,
  upsertCanonicalSqliteDeclarationRows,
} from './sqliteDeclarationRowsTable.js';
import {
  DECLARATION_DELETE_LOG_STORAGE_KEY,
  readRows,
  readStoredArray,
  readStoredObject,
  writeStoredValue,
} from './sqliteDeclarationStorageHelpers.js';

type Row = Record<string, unknown>;

export class SqliteDeclarationLifecycleStore implements DeclarationLifecycleStore {
  constructor(private readonly dbFile: string) {}

  async softDelete(
    targets: DeclarationLifecycleTarget[],
    actor: DeclarationActor,
    _reason: string,
  ): Promise<DeclarationLifecycleOutcome[]> {
    const items = (Array.isArray(targets) ? targets : []).map((target) => ({
      key: `${target.key ?? ''}`,
      soTk: text(target.soTk),
      nhanh: text(target.nhanh),
    }));
    return this.inTransaction((database) => softDeleteInDb(database, items, actor));
  }

  async restore(
    keys: string[],
    _actor: DeclarationActor,
    _reason: string,
  ): Promise<DeclarationLifecycleOutcome[]> {
    return this.inTransaction((database) => {
      const canonicalExists = hasCanonicalSqliteDeclarationRows(database);
      const rows = readRows(database);
      let log = readStoredArray(database, DECLARATION_DELETE_LOG_STORAGE_KEY);
      const changed = new Set<number>();
      const restoredKeys = new Set<string>();
      const outcomes: DeclarationLifecycleOutcome[] = [];

      for (const key of normalizeKeys(keys)) {
        const index = findRowIndex(rows, key);
        if (index < 0) {
          outcomes.push({ key, outcome: 'not_found' });
          continue;
        }
        if (!isDeleted(rows[index])) {
          outcomes.push({ key, outcome: 'already' });
          continue;
        }

        const next = cloneDeclarationRecord(rows[index]);
        delete next.deleted_at;
        rows[index] = next;
        changed.add(index);
        restoredKeys.add(key);
        outcomes.push({ key, outcome: 'done' });
      }

      persistRows(database, canonicalExists, rows, changed);
      if (restoredKeys.size > 0) {
        log = log.filter((entry) => !restoredKeys.has(logEntryKey(entry)));
        writeStoredValue(database, DECLARATION_DELETE_LOG_STORAGE_KEY, log);
      }
      return outcomes;
    });
  }

  async hardDelete(
    keys: string[],
    actor: DeclarationActor,
    _reason: string,
  ): Promise<DeclarationLifecycleOutcome[]> {
    return this.inTransaction((database) => {
      const rows = readRows(database);
      let log = readStoredArray(database, DECLARATION_DELETE_LOG_STORAGE_KEY);
      const removedKeys = new Set<string>();
      const newEntries: unknown[] = [];
      const outcomes: DeclarationLifecycleOutcome[] = [];

      for (const key of normalizeKeys(keys)) {
        const index = findRowIndex(rows, key);
        if (index < 0) {
          outcomes.push({ key, outcome: 'not_found' });
          continue;
        }

        const row = rows[index];
        newEntries.push(
          buildLogEntry(row, text(row.so_tk), text(row.nhanh ?? row.branch ?? row.branch_code), 'hard', new Date().toISOString(), actor),
        );
        rows.splice(index, 1);
        removedKeys.add(key);
        outcomes.push({ key, outcome: 'done' });
      }

      if (removedKeys.size > 0) {
        replaceCanonicalSqliteDeclarationRows(database, rows);
        // Một tờ khai chỉ còn một dòng nhật ký: bản hard thay các dòng soft cũ.
        log = [...log.filter((entry) => !removedKeys.has(logEntryKey(entry))), ...newEntries];
        writeStoredValue(database, DECLARATION_DELETE_LOG_STORAGE_KEY, log);
      }
      return outcomes;
    });
  }

  async resolveDuplicates(
    groups: DuplicateResolutionGroup[],
    actor: DeclarationActor,
  ): Promise<DuplicateResolutionResult> {
    const prepared = prepareDuplicateGroups(groups);
    const result = createEmptyDuplicateResult();
    if (prepared.length === 0) {
      return result;
    }
    return this.inTransaction((database) => {
      const marks = readMarks(database);
      const before = JSON.stringify(marks);
      const now = new Date().toISOString();

      for (const group of prepared) {
        if (group.kind === 'delete') {
          if (!patchKeeperInDb(database, group, actor, now)) {
            continue; // Không có keeper đang hoạt động thì không xóa bản sao nào.
          }
          const targets = group.removeKeys.map((key) => {
            const separator = key.indexOf('_');
            return separator > 0
              ? { key, soTk: text(key.slice(0, separator)), nhanh: text(key.slice(separator + 1)) }
              : { key, soTk: '', nhanh: '' };
          });
          const outcomes = softDeleteInDb(database, targets, actor);
          result.removed += outcomes.filter((entry) => entry.outcome === 'done').length;
          result.deleteGroups += 1;
        } else {
          result.reviewGroups += 1;
        }
        result.marked += applyDuplicateMarks(marks, group, actor, now);
      }

      if (JSON.stringify(marks) !== before) {
        writeStoredValue(database, DUPLICATE_REVIEW_MARKS_KEY, marks);
      }
      return result;
    });
  }

  async readDuplicateReviewMarks(): Promise<DuplicateReviewMarks> {
    return this.inTransaction((database) => readMarks(database));
  }

  private inTransaction<T>(work: (database: Database) => T): T {
    const database = new Database(this.dbFile);
    try {
      return database.transaction(() => work(database))();
    } finally {
      database.close();
    }
  }
}

function readMarks(database: Database): DuplicateReviewMarks {
  return normalizeDuplicateReviewMarks(readStoredObject(database, DUPLICATE_REVIEW_MARKS_KEY));
}

/** Áp patch và dấu rà soát cho keeper; trả false nếu keeper không có hoặc đã xóa mềm. */
function patchKeeperInDb(
  database: Database,
  group: Extract<PreparedDuplicateGroup, { kind: 'delete' }>,
  actor: DeclarationActor,
  now: string,
): boolean {
  const canonicalExists = hasCanonicalSqliteDeclarationRows(database);
  const rows = readRows(database);
  const index = findRowIndex(rows, group.keeperKey);
  if (index < 0 || isDeleted(rows[index])) {
    return false;
  }
  let next = cloneDeclarationRecord(rows[index]);
  if (group.patch) {
    next = applyDeclarationPatch(next, group.patch).nextRecord;
  }
  if (group.keeperReviewed && next.reviewed !== true) {
    next = { ...next, reviewed: true, reviewed_at: now, reviewed_by: actor.username || 'system' };
  }
  rows[index] = next;
  persistRows(database, canonicalExists, rows, new Set([index]));
  return true;
}

function softDeleteInDb(
  database: Database,
  items: Array<{ key: string; soTk: string; nhanh: string }>,
  actor: DeclarationActor,
): DeclarationLifecycleOutcome[] {
  const canonicalExists = hasCanonicalSqliteDeclarationRows(database);
  const rows = readRows(database);
  const log = readStoredArray(database, DECLARATION_DELETE_LOG_STORAGE_KEY);
  const changed = new Set<number>();
  const outcomes: DeclarationLifecycleOutcome[] = [];

  for (const item of items) {
    const index = item.soTk ? findRowIndex(rows, createDeclarationRowKey(item.soTk, item.nhanh)) : -1;
    if (index < 0) {
      outcomes.push({ key: item.key, outcome: 'not_found' });
      continue;
    }
    if (isDeleted(rows[index])) {
      outcomes.push({ key: item.key, outcome: 'already' });
      continue;
    }

    const deletedAt = new Date().toISOString();
    rows[index] = { ...cloneDeclarationRecord(rows[index]), deleted_at: deletedAt };
    changed.add(index);
    log.push(buildLogEntry(rows[index], item.soTk, item.nhanh, 'soft', deletedAt, actor));
    outcomes.push({ key: item.key, outcome: 'done' });
  }

  persistRows(database, canonicalExists, rows, changed);
  if (changed.size > 0) {
    writeStoredValue(database, DECLARATION_DELETE_LOG_STORAGE_KEY, log);
  }
  return outcomes;
}

function persistRows(
  database: Database,
  canonicalExists: boolean,
  rows: Row[],
  changed: ReadonlySet<number>,
): void {
  if (changed.size === 0) {
    return;
  }
  if (!canonicalExists) {
    replaceCanonicalSqliteDeclarationRows(database, rows);
    return;
  }
  upsertCanonicalSqliteDeclarationRows(
    database,
    [...changed].map((index) => ({ row: rows[index], sortOrder: index })),
  );
}

function rowKey(row: Row): string {
  return createDeclarationRowKey(row.so_tk, row.nhanh ?? row.branch ?? row.branch_code);
}

function findRowIndex(rows: readonly Row[], key: string): number {
  return rows.findIndex((row) => rowKey(row) === key);
}

function isDeleted(row: Row): boolean {
  return text(row.deleted_at) !== '';
}

function logEntryKey(entry: unknown): string {
  const value = (entry && typeof entry === 'object' ? entry : {}) as Row;
  return createDeclarationRowKey(value.so_tk, value.nhanh);
}

function buildLogEntry(
  row: Row,
  soTk: string,
  nhanh: string,
  type: 'soft' | 'hard',
  deletedAt: string,
  actor: DeclarationActor,
): Row {
  const company = text(row.company ?? row.ten_dn);
  return {
    so_tk: soTk,
    nhanh,
    mst: text(row.mst),
    company,
    ten_dn: company,
    type,
    deleted_at: deletedAt,
    deleted_by: actor.username,
  };
}

function normalizeKeys(keys: readonly string[]): string[] {
  return [...new Set((Array.isArray(keys) ? keys : []).map((key) => text(key)).filter(Boolean))];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : `${value ?? ''}`.trim();
}
