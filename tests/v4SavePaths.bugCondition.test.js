/*
 * Property 1: Bug Condition - Lưu bền vững, chỉ báo thành công khi máy chủ xác nhận (mức store).
 * **Validates: Requirements 1.1, 1.2, 1.4, 1.7, 1.8, 1.9, 1.10, 1.13, 1.20, 1.21, 1.24**
 *
 * Gọi hàm thật qua `@/lib/store.js` và `@/lib/rules.js`, chỉ giả `fetch` (tests/helpers/v4SavePathsHarness.js).
 * Ca của nhóm chưa sửa chạy dạng `it.fails` theo cờ ở tests/helpers/v4SavePathsFixedGroups.js.
 *
 * // Phản ví dụ trên mã chưa sửa (HEAD e3e5e05):
 * - BC-D1 ["ok","saveImportColumnConfig"]: PUT /api/v4/shared-sync/storage/ui_layout_config_v1 -> 404;
 *   cache vẫn hidden=[history,update,status,agency] (không theo máy chủ, thiếu 'company').
 * - BC-A1 ["fail","saveKpiAdjustment"]: PUT kpi_adjustments_v1 -> 404; cache kpi_adjustments_v1 đổi dù máy chủ lỗi.
 * - BC-A2 ["ok","updateKpiAdjustmentStatus"]: PUT kpi_adjustments_v1 -> 404; phiếu trong cache không có version 2 của máy chủ.
 * - BC-A3 ["ok","removeKpiAdjustment"]: PUT kpi_adjustments_v1 -> 404 (không gọi DELETE /api/v4/kpi-adjustments/:id).
 * - BC-B1 ["fail","saveRules"]: PUT kpi_rules_v2 -> 404; cache kpi_rules_v2 đổi dù máy chủ lỗi.
 * - BC-B2 ["ok","setDefaultRule"]: PUT kpi_rules_v2 -> 404 (lỗi chỉ ghi console); cache activeId=rule-x, versions=[1,1] khác máy chủ.
 * - BC-B3 ["ok","deleteRule"]: PUT kpi_rules_v2 -> 404; cache còn 1 bộ versions=[1], khác máy chủ.
 * - BC-B4 ["fail","restoreRuleCollection"]: PUT kpi_rules_v2 -> 404; máy chủ lỗi nhưng hàm trả thành công.
 * - BC-B5 ["ok","loadRuleSets","thieu-sets"]: đường đọc gửi PUT kpi_rules_v2 -> 404 (persistCollectionSync).
 *   Ghi chú: biến thể cache null (đúng bảng task 1) KHÔNG sinh lệnh trên HEAD vì getRules() trả bộ mặc định;
 *   phản ví dụ chỉ có ở cache thiếu `sets` hoặc bộ quy tắc cũ một bộ.
 * - BC-C2a ["ok","upsertMSTRows",guardedPutStatus=200]: PUT mst_rows_v2, mst_history_v1;
 *   DELETE /api/v4/hq-agencies/0100000003, 0100000004, 0100000005 (1.20); cache mst_rows_v2 khác máy chủ.
 *   Với guardedPutStatus=404 (máy chủ thật hiện nay) PUT mst_rows_v2 -> 404 xảy ra trước nên 1.20 bị che.
 * - BC-C2b ["ok","saveMSTRow"]: PUT mst_rows_v2 -> 404; saveMSTRow ném "Failed to save mst_rows_v2: HTTP 404".
 * Mức store không đếm được unhandled rejection nào trên HEAD (các hàm lib đều được await hoặc tự .catch);
 * unhandled rejection của 1.x sinh ở nơi gọi không chờ (mức hook).
 */
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';
import fc from 'fast-check';

import { clearStorageCache, getItem, updateCachedItem } from '@/lib/storageClient.js';
import {
  IMPORT_AUX_COLUMN_IDS,
  getImportColumnConfig,
  getKpiAdjustments,
  removeKpiAdjustment,
  saveImportColumnConfig,
  saveKpiAdjustment,
  saveMSTRow,
  updateKpiAdjustmentStatus,
  upsertMSTRows,
} from '@/lib/store.js';
import { deleteRule, loadRuleSets, restoreRuleCollection, saveRules, setDefaultRule } from '@/lib/rules.js';
import { createDefaultRuleSetV2 } from '../packages/domain/src/defaultRules.js';
import { captureUnhandledRejections, flushAsync, installFetchStub, settle } from './helpers/v4SavePathsHarness.js';
import { bugIt } from './helpers/v4SavePathsFixedGroups.js';

const PBT_OPTIONS = { numRuns: 20, endOnFailure: true };

const SEED_ADJ = {
  id: 'adj-seed-1', category: 'support_misc', month: '2026-11', status: 'pending', staffName: 'Lan', teamName: 'Team 1',
  quantity: 1, unitPoints: 2, totalPoints: 2, note: 'Ghi chú gốc', createdBy: 'nv.lan', version: 1, history: [],
};

function ruleSet(id, name, version) {
  return { ...createDefaultRuleSetV2(), id, name, version, updatedAt: '2026-11-01T00:00:00.000Z' };
}

const SEED_RULES = { version: 2, activeId: 'rule-v2', sets: [ruleSet('rule-v2', 'Rule v2', 1), ruleSet('rule-x', 'Rule X', 1)] };
const SERVER_RULES = { ...SEED_RULES, activeId: 'rule-x', sets: SEED_RULES.sets.map((set) => ({ ...set, version: 7 })) };
const LEGACY_SINGLE_RULE = ruleSet('legacy-rule', 'Legacy Rule', 1);

const MST_ROW_A = {
  mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1',
  effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên',
};
const SEED_MST = [MST_ROW_A, { ...MST_ROW_A, mst: '0107654321', company: 'Công ty B' }];
const SERVER_MST = [{ ...SEED_MST[0], company: 'Công ty A (máy chủ)' }, SEED_MST[1]];
const SEED_HQ = [
  ['0101234567', 'Công ty A', 'Đại lý 1'],
  ['0107654321', 'Công ty B', 'Đại lý 2'],
  ['0100000003', 'Công ty C', 'Đại lý 3'],
  ['0100000004', 'Công ty D', 'Đại lý 4'],
  ['0100000005', 'Công ty E', 'Đại lý 5'],
].map(([mst, company, agent]) => ({ mst, company, agent, agents: [agent] }));

const reply = (body, status = 200) => ({ status, body });
const rulesHandler = () => reply({ ok: true, data: { collection: SERVER_RULES, ruleSet: SERVER_RULES.sets[0] } });
const RULES_HANDLERS = { '* /api/v4/kpi-rules*': rulesHandler, '* /api/v4/rules*': rulesHandler };
const MST_HANDLERS = {
  'POST /api/v4/mst-assignments/batch': () =>
    reply({ ok: true, data: { created: 0, updated: 1, deleted: 0, historyCount: 1, rows: SERVER_MST } }),
};

function readCache(key) {
  const raw = getItem(key);
  if (raw === null || raw === undefined) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function seedCache(entries) {
  clearStorageCache();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== null && value !== undefined) updateCachedItem(key, JSON.stringify(value));
  }
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const describeCalls = (calls) => calls.map((call) => `${call.method} ${call.path} -> ${call.status}`).join(', ');

let unhandled = null;

beforeEach(() => {
  clearStorageCache();
  unhandled = captureUnhandledRejections();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  unhandled?.restore();
  unhandled = null;
  vi.restoreAllMocks();
  clearStorageCache();
});

/**
 * Một ca = một dòng bảng "Test" của task 1. `ops`: tên thao tác -> hàm gọi; `variants`: chiều phụ (tùy chọn).
 * Mọi vi phạm gom vào `problems` để thông báo lỗi liệt kê đủ phản ví dụ.
 */
function runCase(def) {
  const variants = def.variants ?? [null];
  return fc.assert(
    fc.asyncProperty(
      fc.constantFrom('ok', 'fail'),
      fc.constantFrom(...Object.keys(def.ops)),
      fc.constantFrom(...variants),
      async (mode, opName, variant) => {
        seedCache(def.seed(variant));
        const stub = installFetchStub({ mode, okHandlers: def.okHandlers ?? {}, ...(def.stubOptions?.(variant) ?? {}) });
        const unhandledBefore = unhandled.events.length;
        const before = readCache(def.key);
        let outcome;
        try {
          outcome = await settle(def.ops[opName]);
          await flushAsync();
        } finally {
          stub.restore();
        }

        const problems = [];
        const guarded = stub.guardedPuts();
        if (guarded.length) problems.push(`PUT khóa bị chặn: ${describeCalls(guarded)}`);
        const newUnhandled = unhandled.events.slice(unhandledBefore);
        if (newUnhandled.length) {
          problems.push(`unhandled rejection: ${newUnhandled.map((e) => e?.message ?? String(e)).join(' | ')}`);
        }
        if (mode === 'fail' && !def.readOnly) {
          if (outcome.ok !== false) problems.push('máy chủ lỗi nhưng thao tác trả thành công');
          if (!sameJson(readCache(def.key), before)) problems.push(`cache ${def.key} đổi dù máy chủ lỗi`);
        }
        def.check?.({ mode, outcome, stub, problems });
        expect(problems, `mode=${mode} op=${opName} variant=${variant}`).toEqual([]);
      },
    ),
    { ...PBT_OPTIONS, ...(def.examples ? { examples: def.examples } : {}) },
  );
}

describe('BC-D cấu hình cột tab Danh sách (mức store)', () => {
  bugIt('D')('BC-D1 saveImportColumnConfig chỉ đổi cache bằng dữ liệu máy chủ, không PUT ui_layout_config_v1', () =>
    runCase({
      key: 'ui_layout_config_v1',
      seed: () => ({ ui_layout_config_v1: {} }),
      ops: {
        saveImportColumnConfig: () =>
          saveImportColumnConfig({ hidden: [...IMPORT_AUX_COLUMN_IDS, 'status', 'agency'] }, { actor: 'admin' }),
      },
      okHandlers: {
        'PUT /api/v4/ui-preferences/import-columns': ({ body }) =>
          reply({
            ok: true,
            data: {
              layout: { importData: { columns: { hidden: [...(body?.hidden ?? []), 'company'], version: 2, widths: body?.widths ?? {} } } },
              updatedAt: '2026-11-24T03:10:00.000Z',
            },
          }),
      },
      check: ({ mode, problems }) => {
        if (mode === 'ok' && !getImportColumnConfig().hidden.includes('company')) {
          problems.push(`cache không theo máy chủ: hidden=${JSON.stringify(getImportColumnConfig().hidden)}`);
        }
      },
    }));
});

describe('BC-A Điểm KPI +/- (mức store)', () => {
  const seed = () => ({ kpi_adjustments_v1: [SEED_ADJ] });
  const findCached = (id) => (readCache('kpi_adjustments_v1') || []).find((entry) => entry?.id === id);

  bugIt('A')('BC-A1 saveKpiAdjustment tạo phiếu qua API, cache theo phiếu máy chủ trả về', () =>
    runCase({
      key: 'kpi_adjustments_v1',
      seed,
      ops: {
        saveKpiAdjustment: () =>
          saveKpiAdjustment(
            { category: 'support_misc', month: '2026-11', staffName: 'Lan', teamName: 'Team 1', quantity: 1, unitPoints: 2, note: 'ACCEPT' },
            { actor: 'nv.lan', permissions: { adjustSubmit: true } },
          ),
      },
      okHandlers: {
        'POST /api/v4/kpi-adjustments': ({ body }) =>
          reply(
            {
              ok: true,
              data: { ...body, id: 'adj-srv-1', status: 'pending', version: 1, createdBy: 'srv.creator', updatedBy: 'srv.creator', history: [] },
            },
            201,
          ),
      },
      check: ({ mode, problems }) => {
        const saved = getKpiAdjustments().find((entry) => entry.id === 'adj-srv-1');
        if (mode === 'ok' && saved?.createdBy !== 'srv.creator') {
          problems.push(`không có phiếu adj-srv-1 của máy chủ (createdBy=${saved?.createdBy})`);
        }
      },
    }));

  bugIt('A')('BC-A2 updateKpiAdjustmentStatus từ chối qua API, giữ ghi chú gốc', () =>
    runCase({
      key: 'kpi_adjustments_v1',
      seed,
      ops: {
        updateKpiAdjustmentStatus: () =>
          updateKpiAdjustmentStatus('adj-seed-1', 'rejected', {
            note: 'Thiếu chứng từ',
            actor: 'tp.minh',
            permissions: { adjustApprove: true },
          }),
      },
      okHandlers: {
        'POST /api/v4/kpi-adjustments/:id/status': () =>
          reply({ ok: true, data: { ...SEED_ADJ, status: 'rejected', version: 2, rejectedBy: 'tp.minh' } }),
      },
      check: ({ mode, problems }) => {
        const cached = findCached('adj-seed-1');
        if (mode === 'ok' && !(cached?.status === 'rejected' && cached?.version === 2 && cached?.note === 'Ghi chú gốc')) {
          problems.push(`phiếu trong cache khác máy chủ: ${JSON.stringify({ status: cached?.status, version: cached?.version, note: cached?.note })}`);
        }
      },
    }));

  bugIt('A')('BC-A3 removeKpiAdjustment xóa qua API, chỉ bỏ khỏi cache khi máy chủ xác nhận', () =>
    runCase({
      key: 'kpi_adjustments_v1',
      seed,
      ops: {
        removeKpiAdjustment: () =>
          removeKpiAdjustment('adj-seed-1', { actor: 'tp.minh', permissions: { adjustApprove: true, adjustSubmit: true } }),
      },
      okHandlers: {
        'DELETE /api/v4/kpi-adjustments/:id': ({ params }) => reply({ ok: true, data: { deleted: true, id: params.id } }),
      },
      check: ({ mode, problems }) => {
        if (mode === 'ok' && findCached('adj-seed-1')) problems.push('phiếu adj-seed-1 vẫn còn trong cache');
      },
    }));
});

describe('BC-B Quy tắc KPI (mức store)', () => {
  const seed = () => ({ kpi_rules_v2: SEED_RULES });
  const expectServerRules = ({ mode, problems }) => {
    if (mode === 'ok' && !sameJson(readCache('kpi_rules_v2'), SERVER_RULES)) {
      const cached = readCache('kpi_rules_v2');
      problems.push(
        `cache kpi_rules_v2 khác dữ liệu máy chủ: activeId=${cached?.activeId}, versions=${JSON.stringify(cached?.sets?.map((s) => s.version))}`,
      );
    }
  };
  const writeCase = (ops) => ({ key: 'kpi_rules_v2', seed, ops, okHandlers: RULES_HANDLERS, check: expectServerRules });

  bugIt('B')('BC-B1 saveRules ghi qua API quy tắc', () =>
    runCase(writeCase({ saveRules: () => saveRules({ ...SEED_RULES.sets[0], applyFrom: '2099-12-31' }, { actor: 'admin' }) })));

  bugIt('B')('BC-B2 setDefaultRule chờ máy chủ, báo lỗi khi máy chủ lỗi', () =>
    runCase(writeCase({ setDefaultRule: () => setDefaultRule('rule-x', { actor: 'admin' }) })));

  bugIt('B')('BC-B3 deleteRule chờ máy chủ', () => runCase(writeCase({ deleteRule: () => deleteRule('rule-x', { actor: 'admin' }) })));

  bugIt('B')('BC-B4 restoreRuleCollection chờ máy chủ', () =>
    runCase(writeCase({ restoreRuleCollection: () => restoreRuleCollection(SEED_RULES, { actor: 'admin' }) })));

  // loadRuleCollection() không export; loadRuleSets() gọi thẳng nó (src/lib/rules.js).
  // Biến thể cache: null (như bảng task 1), bộ quy tắc thiếu `sets`, bộ quy tắc cũ một bộ (đường persistCollectionSync).
  bugIt('B')('BC-B5 đường đọc loadRuleCollection không gửi lệnh nào (KT-15)', () =>
    runCase({
      key: 'kpi_rules_v2',
      readOnly: true,
      variants: ['null', 'thieu-sets', 'bo-cu-don-le'],
      examples: [['ok', 'loadRuleSets', 'null'], ['ok', 'loadRuleSets', 'thieu-sets']],
      seed: (variant) => ({ kpi_rules_v2: { null: null, 'thieu-sets': {}, 'bo-cu-don-le': LEGACY_SINGLE_RULE }[variant] }),
      ops: { loadRuleSets: () => loadRuleSets() },
      check: ({ stub, problems }) => {
        if (stub.calls.length) problems.push(`đường đọc gửi lệnh: ${describeCalls(stub.calls)}`);
      },
    }));
});

describe('BC-C2 Gán MST và Đại lý (mức store)', () => {
  const seed = () => ({ mst_rows_v2: SEED_MST, hq_agencies_v1: SEED_HQ });
  const checkMst = ({ mode, stub, problems }) => {
    const hqDeletes = stub.callsTo('DELETE', /\/api\/v4\/hq-agencies\//);
    if (hqDeletes.length) problems.push(`xóa Đại lý HQ ngoài phạm vi (1.20): ${describeCalls(hqDeletes)}`);
    if (mode === 'ok' && !sameJson(readCache('mst_rows_v2'), SERVER_MST)) problems.push('cache mst_rows_v2 khác dữ liệu máy chủ');
  };

  // Biến thể guardedPutStatus 200: giả lập lúc đường ghi MST chạy được, để lộ lỗi 1.20 đang bị 404 che.
  bugIt('C2')('BC-C2a upsertMSTRows ghi lô qua API, không xóa Đại lý HQ khác', () =>
    runCase({
      key: 'mst_rows_v2',
      seed,
      variants: [404, 200],
      examples: [['ok', 'upsertMSTRows', 200]],
      stubOptions: (guardedPutStatus) => ({ guardedPutStatus }),
      ops: {
        upsertMSTRows: () =>
          upsertMSTRows([{ ...SEED_MST[0], effective_to: '2026-12-31' }, SEED_MST[1]], { actor: 'admin', detail: 't' }),
      },
      okHandlers: MST_HANDLERS,
      check: checkMst,
    }));

  bugIt('C2')('BC-C2b saveMSTRow ghi một dòng qua API', () =>
    runCase({
      key: 'mst_rows_v2',
      seed,
      ops: {
        saveMSTRow: () =>
          saveMSTRow({ ...SEED_MST[0], person_export: 'Lan' }, { originalKey: '0101234567__2026-01-01__', actor: 'admin' }),
      },
      okHandlers: MST_HANDLERS,
      check: (ctx) => {
        checkMst(ctx);
        if (ctx.mode === 'ok' && ctx.outcome.value?.ok !== true) {
          ctx.problems.push(`saveMSTRow không trả ok: ${ctx.outcome.error?.message ?? JSON.stringify(ctx.outcome.value)}`);
        }
      },
    }));
});
