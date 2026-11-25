/*
 * Property 4: Bug Condition - Không còn PUT shared-sync cho năm khóa, không unhandled rejection.
 * **Validates: Requirements 2.27, 2.21, 2.22**
 *
 * Chuỗi 1–15 thao tác lưu thật (gọi qua `@/lib/store.js`, `@/lib/rules.js`), chỉ giả `fetch`. Mỗi thao tác gặp máy chủ
 * trả lời ngẫu nhiên: thành công, 403, 409, 500 hoặc mất mạng. Sau mỗi chuỗi: không có PUT shared-sync nào tới năm
 * khóa bị chặn, không có unhandled rejection; thao tác gặp lỗi thì cache giữ nguyên và nơi gọi nhận được lỗi.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { clearStorageCache, getItem, updateCachedItem } from '@/lib/storageClient.js';
import {
  IMPORT_AUX_COLUMN_IDS,
  removeKpiAdjustment,
  saveImportColumnConfig,
  saveKpiAdjustment,
  saveMSTRow,
  setTeamRoster,
  updateKpiAdjustmentStatus,
  upsertMSTRows,
} from '@/lib/store.js';
import { deleteRule, restoreRuleCollection, saveRules, setDefaultRule } from '@/lib/rules.js';
import { createDefaultRuleSetV2 } from '../packages/domain/src/defaultRules.js';
import { createKpiAdjustmentsFakeServer } from './helpers/kpiAdjustmentsFakeServer.js';
import { createKpiRulesFakeServer } from './helpers/kpiRulesFakeServer.js';
import { createMstAssignmentsFakeServer } from './helpers/mstAssignmentsFakeServer.js';
import { GUARDED_KEYS, captureUnhandledRejections, flushAsync, installFetchStub, settle } from './helpers/v4SavePathsHarness.js';

const WATCHED_KEYS = [...GUARDED_KEYS, 'team_roster_v1'];
const ruleSet = (id, name) => ({ ...createDefaultRuleSetV2(), id, name, version: 1, updatedAt: '2026-11-01T00:00:00.000Z' });
const SEED_RULES = { version: 2, activeId: 'rule-v2', sets: [ruleSet('rule-v2', 'Rule v2'), ruleSet('rule-x', 'Rule X')] };
const mstRow = (mst, overrides = {}) => ({
  mst, company: `Công ty ${mst.slice(-2)}`, person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1',
  effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên', ...overrides,
});
const SEED_MST = [mstRow('0101234567'), mstRow('0107654321')];
const mstKey = (row) => `${row.mst}__${row.effective_from}__${row.effective_to}`;
const readCache = (key) => {
  try { return JSON.parse(getItem(key) ?? 'null'); } catch { return null; }
};
const snapshot = () => WATCHED_KEYS.map((key) => getItem(key) ?? null);

const name = fc.constantFrom('Phương', 'Hạnh', 'Lan', 'Tuấn', '');
const index = fc.integer({ min: 0, max: 5 });
const operation = fc.oneof(
  fc.record({ op: fc.constant('saveKpiAdjustment'), quantity: fc.integer({ min: 1, max: 5 }) }),
  fc.record({ op: fc.constant('updateKpiAdjustmentStatus'), status: fc.constantFrom('approved', 'rejected') }),
  fc.record({ op: fc.constant('removeKpiAdjustment') }),
  fc.record({ op: fc.constant('saveRules'), applyFrom: fc.constantFrom('2026-01-01', '2026-07-01', '2099-12-31'), index }),
  fc.record({ op: fc.constant('setDefaultRule'), index }),
  fc.record({ op: fc.constant('deleteRule'), index }),
  fc.record({ op: fc.constant('restoreRuleCollection') }),
  fc.record({ op: fc.constant('upsertMSTRows'), index, name, addMst: fc.constantFrom(null, '0100000003', '0100000004') }),
  fc.record({ op: fc.constant('saveMSTRow'), index, name }),
  fc.record({ op: fc.constant('saveImportColumnConfig'), hidden: fc.subarray(['status', 'agency', 'company']) }),
  fc.record({ op: fc.constant('setTeamRoster'), members: fc.uniqueArray(fc.constantFrom('Phương', 'Hạnh', 'Lan', 'Tuấn'), { maxLength: 3 }) }),
);
const serverMode = fc.constantFrom('ok', 'ok', '403', '409', '500', 'network');
const sequence = fc.array(fc.tuple(operation, serverMode), { minLength: 1, maxLength: 15 });

/** Gọi đúng hàm lưu thật với tham số hợp lệ dựng từ dữ liệu đang có trong cache. */
function run(step) {
  const adjustments = readCache('kpi_adjustments_v1') ?? [];
  const rules = readCache('kpi_rules_v2') ?? SEED_RULES;
  const mstRows = readCache('mst_rows_v2') ?? [];
  const pick = (list, at) => list[at % Math.max(list.length, 1)];
  const newAdjustment = (quantity = 1) =>
    saveKpiAdjustment(
      { category: 'support_misc', month: '2026-11', staffName: 'Lan', teamName: 'Team 1', quantity, unitPoints: 2, note: 'PBT' },
      { actor: 'nv.lan', permissions: { adjustSubmit: true } },
    );
  switch (step.op) {
    case 'saveKpiAdjustment':
      return newAdjustment(step.quantity);
    case 'updateKpiAdjustmentStatus': {
      const pending = adjustments.find((entry) => entry.status === 'pending');
      if (!pending) return newAdjustment();
      return updateKpiAdjustmentStatus(pending.id, step.status, { note: 'Thiếu chứng từ', actor: 'tp.minh', permissions: { adjustApprove: true } });
    }
    case 'removeKpiAdjustment':
      if (!adjustments.length) return newAdjustment();
      return removeKpiAdjustment(adjustments[0].id, { actor: 'tp.minh', permissions: { adjustApprove: true, adjustSubmit: true } });
    case 'saveRules':
      return saveRules({ ...pick(rules.sets, step.index), applyFrom: step.applyFrom }, { actor: 'admin' });
    case 'setDefaultRule':
      return setDefaultRule(pick(rules.sets, step.index).id, { actor: 'admin' });
    case 'deleteRule':
      return deleteRule(pick(rules.sets, step.index).id, { actor: 'admin' });
    case 'restoreRuleCollection':
      return restoreRuleCollection(SEED_RULES, { actor: 'admin' });
    case 'upsertMSTRows': {
      const next = mstRows.map((row, at) => (at === step.index % Math.max(mstRows.length, 1) ? { ...row, person_export: step.name } : row));
      if (step.addMst && !next.some((row) => row.mst === step.addMst)) next.push(mstRow(step.addMst));
      return upsertMSTRows(next, { actor: 'admin', detail: 'PBT' });
    }
    case 'saveMSTRow': {
      if (!mstRows.length) return saveMSTRow(mstRow('0100000005'), { actor: 'admin' });
      const row = pick(mstRows, step.index);
      return saveMSTRow({ ...row, team: `Team ${step.name || 'trống'}` }, { originalKey: mstKey(row), actor: 'admin' });
    }
    case 'saveImportColumnConfig':
      return saveImportColumnConfig({ hidden: [...IMPORT_AUX_COLUMN_IDS, ...step.hidden] }, { actor: 'admin' });
    case 'setTeamRoster':
      return setTeamRoster({ version: 1, teams: [{ id: 'team-1', name: 'Team 1', members: step.members.map((member) => ({ name: member })) }] }, { actor: 'admin' });
    default:
      throw new Error(`thao tác lạ: ${step.op}`);
  }
}

describe('Property 4: không còn PUT shared-sync cho năm khóa, không unhandled rejection', () => {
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

  it('chuỗi thao tác lưu bất kỳ, máy chủ lúc được lúc lỗi', async () => {
    const stats = { steps: 0, okWrites: 0, failedWrites: 0, domains: new Set() };

    await fc.assert(
      fc.asyncProperty(sequence, async (steps) => {
        clearStorageCache();
        const adjustmentsServer = createKpiAdjustmentsFakeServer({ actor: { username: 'nv.lan', adjustApprove: false } });
        const rulesServer = createKpiRulesFakeServer({ initial: SEED_RULES });
        const mstServer = createMstAssignmentsFakeServer({ initial: SEED_MST });
        updateCachedItem('kpi_rules_v2', JSON.stringify(SEED_RULES));
        updateCachedItem('mst_rows_v2', JSON.stringify(mstServer.state.rows));
        const toUrl = ({ path, query }) => (Object.keys(query ?? {}).length ? `${path}?${new URLSearchParams(query)}` : path);
        const viaServer = (server) => (call) => server.handle(call.method, toUrl(call), call.body);
        const stub = installFetchStub({
          mode: 'ok',
          failOpenPuts: true,
          okHandlers: {
            '* /api/v4/kpi-adjustments*': viaServer(adjustmentsServer),
            '* /api/v4/kpi-rules*': viaServer(rulesServer),
            '* /api/v4/rules*': viaServer(rulesServer),
            'POST /api/v4/mst-assignments/batch': viaServer(mstServer),
            'PUT /api/v4/ui-preferences/import-columns': ({ body }) => ({
              status: 200,
              body: { ok: true, data: { layout: { importData: { columns: { hidden: body?.hidden ?? [], version: 2, widths: body?.widths ?? {} } } }, updatedAt: '2026-11-24T03:10:00.000Z' } },
            }),
          },
        });
        const unhandledBefore = unhandled.events.length;
        const problems = [];

        try {
          for (const [step, mode] of steps) {
            stub.setMode(mode === 'ok' ? 'ok' : mode === 'network' ? 'network' : 'fail', mode === 'ok' || mode === 'network' ? 500 : Number(mode));
            const callsBefore = stub.calls.length;
            const before = snapshot();

            const outcome = await settle(() => run(step));

            // Lệnh ghi tới máy chủ của thao tác này (không tính nhật ký thao tác, vốn là ghi nền ngoài phạm vi).
            const writes = stub.calls.slice(callsBefore).filter((call) => call.method !== 'GET' && !call.path.endsWith('/audit_logs_v1'));
            stats.steps += 1;
            if (mode === 'ok') {
              if (writes.length && outcome.ok) {
                stats.okWrites += 1;
                stats.domains.add(step.op);
              }
              continue;
            }
            const label = `${step.op} khi máy chủ ${mode}`;
            if (JSON.stringify(snapshot()) !== JSON.stringify(before)) problems.push(`${label}: cache đổi dù máy chủ lỗi`);
            if (writes.length) {
              stats.failedWrites += 1;
              if (outcome.ok !== false) problems.push(`${label}: máy chủ lỗi nhưng thao tác trả thành công`);
            }
          }
          await flushAsync();
        } finally {
          stub.restore();
        }

        const guarded = stub.guardedPuts();
        if (guarded.length) problems.push(`PUT khóa bị chặn: ${guarded.map((call) => `${call.method} ${call.path}`).join(', ')}`);
        const newUnhandled = unhandled.events.slice(unhandledBefore);
        if (newUnhandled.length) problems.push(`unhandled rejection: ${newUnhandled.map((error) => error?.message ?? String(error)).join(' | ')}`);
        expect(problems).toEqual([]);
      }),
      { numRuns: 100 },
    );

    // Tự kiểm: phép thử không rỗng. Có đủ lệnh ghi thành công và lệnh ghi gặp lỗi, ở mọi thao tác.
    expect(stats.okWrites).toBeGreaterThan(100);
    expect(stats.failedWrites).toBeGreaterThan(100);
    expect([...stats.domains].sort()).toEqual([
      'deleteRule', 'removeKpiAdjustment', 'restoreRuleCollection', 'saveImportColumnConfig', 'saveKpiAdjustment', 'saveMSTRow',
      'saveRules', 'setDefaultRule', 'setTeamRoster', 'updateKpiAdjustmentStatus', 'upsertMSTRows',
    ]);
  }, 120_000);
});