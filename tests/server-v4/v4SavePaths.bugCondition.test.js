/*
 * Property 1: Bug Condition - Máy chủ lưu đủ và đọc lại đúng (mức máy chủ, pool giả).
 * **Validates: Requirements 1.6, 1.7, 1.18, 1.19, 1.23, 2.29**
 *
 * Pool giả ghi lại mọi câu SQL; bản "có giao dịch" coi câu giữa BEGIN và ROLLBACK là chưa commit.
 * Ca của nhóm chưa sửa chạy dạng `it.fails` theo cờ ở tests/helpers/v4SavePathsFixedGroups.js.
 *
 * // Phản ví dụ trên mã chưa sửa (HEAD e3e5e05):
 * - BC-A5: INSERT INTO kpi_adjustments có params[21] = null, params[23] = null (1.6; từ migration 030 có thêm cột declaration_points đứng trước).
 * - BC-A6: câu SELECT theo mã thiếu "AS created_by", "AS approved_by", "deleted_at IS NULL".
 * - BC-B9: câu đã commit còn "DELETE FROM kpi_rule_sets" (chạy ngoài giao dịch, 2.29).
 * - BC-B10: sets[0].applyFrom = "2099-12-31T00:00:00.000Z" (2.7).
 * - BC-C1: id INSERT teams/team_members là UUID ngẫu nhiên; có "DELETE FROM team_members WHERE snapshot_key = $1" (1.19).
 * - BC-C2e: câu đọc gán MST thiếu "upper(ma.valid_during) - 1" và "person_import_name" (KT-07, QĐ-06).
 * - BC-C2f: GET mst_history_v1 trả [] (1.18).
 * - BC-D5: GET ui_layout_config_v1 trả {} (1.23).
 */
import { describe, expect, vi } from 'vitest';

import { readSharedSyncValue } from '../../server-v4/src/app/shared-sync/sharedSyncStorage.ts';
import { PostgresKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/postgresKpiAdjustmentsStore.ts';
import { PostgresKpiRulesAsyncReader } from '../../server-v4/src/modules/kpi-rules/postgresKpiRulesAsyncReader.ts';
import { PostgresKpiRulesStore } from '../../server-v4/src/modules/kpi-rules/postgresKpiRulesStore.ts';
import { PostgresMstAssignmentAsyncReader } from '../../server-v4/src/modules/mst-assignments/postgresMstAssignmentAsyncReader.ts';
import { PostgresTeamsStore } from '../../server-v4/src/modules/teams/postgresTeamsStore.ts';
import { LEGACY_BUSINESS_HOT_PATH_KEYS } from '../../server-v4/src/persistence/businessSnapshotReader.ts';
import { createDefaultRuleSetV2 } from '../../packages/domain/src/defaultRules.js';
import { bugIt } from '../helpers/v4SavePathsFixedGroups.js';

function createFakePool(respond = () => ({ rows: [], rowCount: 1 }), { withConnect = false } = {}) {
  const log = [];
  const query = vi.fn(async (sql, params) => {
    const text = `${sql}`;
    log.push({ sql: text, params });
    return respond(text, params, log);
  });
  const pool = { query };
  if (withConnect) {
    pool.connect = async () => ({ query, release() {} });
  }
  return { pool, log };
}

/** Câu đã commit: ngoài giao dịch, hoặc trong BEGIN..COMMIT; câu trong BEGIN..ROLLBACK (hoặc chưa đóng) bị bỏ. */
function committedStatements(log) {
  const committed = [];
  let pending = null;
  for (const { sql } of log) {
    const head = sql.trim().split(/\s+/)[0].toUpperCase();
    if (head === 'BEGIN') pending = [];
    else if (head === 'COMMIT') {
      committed.push(...(pending ?? []));
      pending = null;
    } else if (head === 'ROLLBACK') pending = null;
    else if (pending) pending.push(sql);
    else committed.push(sql);
  }
  return committed;
}

/** Giá trị tham số của một cột trong câu `INSERT INTO t (cột...) VALUES ($n...)`. */
function insertParam(call, column) {
  const columns = /INSERT INTO\s+\w+\s*\(([^)]*)\)/i.exec(call.sql)?.[1]?.split(',').map((c) => c.trim()) ?? [];
  const values = /VALUES\s*\(([^)]*)\)/i.exec(call.sql)?.[1]?.split(',').map((v) => v.trim()) ?? [];
  const token = values[columns.indexOf(column)] ?? '';
  const index = Number(/^\$(\d+)/.exec(token)?.[1]);
  return Number.isInteger(index) ? call.params?.[index - 1] : undefined;
}

function createFallbackReader(overrides = {}) {
  return {
    getSourceKind: () => 'dual-write',
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ':memory:',
    readRuleCollection: vi.fn(async () => null),
    readMstAssignmentRows: vi.fn(async () => []),
    ...overrides,
  };
}

describe('BC-A Điểm KPI +/- (mức máy chủ)', () => {
  bugIt('A')('BC-A5 createAdjustment lưu người tạo và người cập nhật', async () => {
    const { pool, log } = createFakePool(() => ({ rows: [], rowCount: 1 }));
    const record = {
      id: 'adj-1',
      category: 'support_misc',
      month: '2026-11',
      status: 'pending',
      staffName: 'Lan',
      teamName: 'Team 1',
      quantity: 1,
      unitPoints: 2,
      totalPoints: 2,
      references: [],
      note: 'Ghi chú gốc',
      createdAt: '2026-11-24T02:00:00.000Z',
      createdBy: 'nv.lan',
      updatedAt: '2026-11-24T02:00:00.000Z',
      updatedBy: 'nv.lan',
      history: [],
      version: 1,
    };

    await new PostgresKpiAdjustmentsStore(pool).createAdjustment(record);

    const insert = log.find((call) => /INSERT INTO kpi_adjustments/i.test(call.sql));
    expect(insert, 'không có câu INSERT INTO kpi_adjustments').toBeTruthy();
    expect({ createdBy: insert.params[21], updatedBy: insert.params[23] }).toEqual({ createdBy: 'nv.lan', updatedBy: 'nv.lan' });
  });

  bugIt('A')('BC-A6 readAdjustmentById đọc người tạo, người duyệt và bỏ phiếu đã xóa', async () => {
    const { pool, log } = createFakePool(() => ({ rows: [] }));

    await new PostgresKpiAdjustmentsStore(pool).readAdjustmentById('adj-1');

    const select = log.find((call) => /^\s*SELECT[\s\S]*FROM kpi_adjustments/i.test(call.sql));
    expect(select, 'không có câu SELECT FROM kpi_adjustments').toBeTruthy();
    expect({
      createdBy: /\bAS created_by\b/i.test(select.sql),
      approvedBy: /\bAS approved_by\b/i.test(select.sql),
      deletedFilter: /deleted_at IS NULL/i.test(select.sql),
    }).toEqual({ createdBy: true, approvedBy: true, deletedFilter: true });
  });
});

describe('BC-B Quy tắc KPI (mức máy chủ)', () => {
  bugIt('B')('BC-B9 writeRuleCollection lỗi giữa chừng không mất bộ quy tắc nào', async () => {
    let inserts = 0;
    const { pool, log } = createFakePool(
      (sql) => {
        if (/INSERT INTO kpi_rule_sets/i.test(sql)) {
          inserts += 1;
          if (inserts === 2) throw new Error('insert boom');
        }
        return { rows: [], rowCount: 1 };
      },
      { withConnect: true },
    );
    const collection = {
      version: 2,
      activeId: 'rule-v2',
      sets: [
        { ...createDefaultRuleSetV2(), id: 'rule-v2', name: 'Rule v2', version: 1 },
        { ...createDefaultRuleSetV2(), id: 'rule-x', name: 'Rule X', version: 1 },
      ],
    };

    await expect(new PostgresKpiRulesStore(pool).writeRuleCollection(collection)).rejects.toThrow();

    expect(committedStatements(log).filter((sql) => /DELETE FROM kpi_rule_sets/i.test(sql))).toEqual([]);
  });

  bugIt('B')('BC-B10 readRuleCollection giữ nguyên ngày "Áp dụng từ"', async () => {
    const { pool } = createFakePool(() => ({
      rows: [
        {
          id: '00000000-0000-0000-0000-000000000001',
          name: 'Rule v2',
          rules_jsonb: { id: 'rule-v2', name: 'Rule v2', applyFrom: '2099-12-31' },
          is_active: true,
          created_at: '2026-11-01T00:00:00.000Z',
          activated_at: null,
        },
      ],
    }));

    const collection = await new PostgresKpiRulesAsyncReader(createFallbackReader(), pool).readRuleCollection();

    expect(collection.sets[0].applyFrom).toBe('2099-12-31');
  });
});

describe('BC-C1 Tổ đội giữ mã dòng (mức máy chủ)', () => {
  bugIt('C1')('BC-C1 writeRoster dùng lại mã dòng teams/team_members theo mã cũ, không xóa toàn bộ', async () => {
    const { pool, log } = createFakePool((sql) => {
      if (/^\s*SELECT[\s\S]*FROM team_members\b/i.test(sql)) {
        return { rows: [{ id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'team-1-phuong', full_name: 'Phương' }] };
      }
      if (/^\s*SELECT[\s\S]*FROM teams\b/i.test(sql)) {
        return { rows: [{ id: 'row-t1', legacy_team_id: 'team-1' }] };
      }
      return { rows: [] };
    });
    const roster = { version: 1, teams: [{ id: 'team-1', name: 'Team 1', members: [{ id: 'team-1-phuong', name: 'Phương' }] }] };

    await new PostgresTeamsStore(pool).writeRoster(roster);

    const teamInsert = log.find((call) => /INSERT INTO teams\b/i.test(call.sql) && insertParam(call, 'legacy_team_id') === 'team-1');
    const memberInsert = log.find(
      (call) => /INSERT INTO team_members\b/i.test(call.sql) && insertParam(call, 'legacy_member_id') === 'team-1-phuong',
    );
    const wipeMembers = log.filter((call) => /DELETE FROM team_members/i.test(call.sql) && !/id\s*=\s*ANY/i.test(call.sql));
    expect({
      teamRowId: teamInsert && insertParam(teamInsert, 'id'),
      memberRowId: memberInsert && insertParam(memberInsert, 'id'),
      wipeMembers: wipeMembers.map((call) => call.sql),
    }).toEqual({ teamRowId: 'row-t1', memberRowId: 'row-m1', wipeMembers: [] });
  });
});

describe('BC-C2 Gán MST và Đại lý (mức máy chủ)', () => {
  bugIt('C2')('BC-C2e readMstAssignmentRows đọc ngày hết hiệu lực đóng và tên chụp lại', async () => {
    const { pool, log } = createFakePool(() => ({ rows: [] }));

    await new PostgresMstAssignmentAsyncReader(createFallbackReader(), pool).readMstAssignmentRows();

    const sql = log.map((call) => call.sql).join('\n');
    expect({
      closedUpper: sql.includes('upper(ma.valid_during) - 1'),
      snapshotName: sql.includes('person_import_name'),
    }).toEqual({ closedUpper: true, snapshotName: true });
  });

  bugIt('C2')('BC-C2f GET mst_history_v1 đọc lịch sử gán MST từ máy chủ', async () => {
    const entry = {
      id: 'mst-evt-7',
      mst: '0101234567',
      field: 'person_import',
      from: 'A',
      to: 'B',
      actor: 'admin',
      timestamp: '2026-11-24T03:10:00.000Z',
      rowKey: '0101234567__2026-01-01__',
      type: 'update',
    };
    const persistence = {
      mstAssignmentsReader: { readMstAssignmentRows: vi.fn(async () => []), readHistoryEntries: vi.fn(async () => [entry]) },
    };

    await expect(readSharedSyncValue(persistence, 'mst_history_v1')).resolves.toEqual([entry]);
  });
});

describe('BC-D cấu hình cột tab Danh sách (mức máy chủ)', () => {
  bugIt('D')('BC-D5 GET ui_layout_config_v1 trả cấu hình cột đã lưu của tài khoản', async () => {
    const layout = { importData: { columns: { hidden: ['history', 'update', 'status', 'agency'], version: 2, widths: { mst: 140 } } } };
    const persistence = { uiPreferencesStore: { readLayout: vi.fn(async () => layout) } };

    await expect(readSharedSyncValue(persistence, 'ui_layout_config_v1', { username: 'admin', role: 'admin' })).resolves.toEqual(layout);
  });
});
