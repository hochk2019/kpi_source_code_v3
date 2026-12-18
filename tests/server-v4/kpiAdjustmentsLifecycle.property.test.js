import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { KpiAdjustmentsService } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts';
import { createDefaultAdjustmentSettings } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsStore.ts';
import { ROSTER } from './helpers/slipFixtures.js';

// Property 8 (spec v4-save-paths-data-loss-fix, task 5.8): máy chủ tự kiểm quyền; vòng đời phiếu giữ đúng luật.
// Store giả trong bộ nhớ theo cùng luật store PostgreSQL: lệch phiên bản hoặc phiếu đã xóa thì từ chối.
// kpi-adjustments-upgrade A3: nhân viên phải gắn hồ sơ Tổ đội và chỉ đề xuất cho chính mình;
// staffName của mỗi actor khớp hồ sơ đó để phiếu tạo luôn hợp lệ.
const actor = (username, permissions, memberName = null) => ({
  username, role: 'staff', name: username, permissions, memberId: null, memberName, teamId: null, teamName: null,
});
const ACTORS = {
  staff: actor('nv.lan', { adjustSubmit: true }, 'Đặng Thu Hà'),
  staff2: actor('nv.hoa', { adjustSubmit: true }, 'Nguyễn Xuân Hòa'),
  lead: actor('tp.minh', { adjustSubmit: true, adjustApprove: true }),
  admin: actor('admin', { adjustSubmit: true, adjustApprove: true, adjustOverridePoints: true }),
};
const STAFF_NAME_OF = { staff: 'Đặng Thu Hà', staff2: 'Nguyễn Xuân Hòa', lead: 'Hà bé', admin: 'Hà bé' };
const READERS = {
  readRoster: async () => ROSTER,
  readDeclarations: async () => [],
  now: () => new Date('2026-12-04T03:00:00Z'),
};

function createMemoryStore() {
  const rows = new Map();
  const clone = (value) => structuredClone(value);
  return {
    rows,
    snapshot: () => JSON.stringify([...rows.entries()]),
    readAdjustmentById: async (id) => {
      const row = rows.get(id);
      return row && !row.deletedAt ? clone(row) : null;
    },
    createAdjustment: async (record) => {
      rows.set(record.id, clone(record));
      return clone(record);
    },
    updateAdjustment: async (record) => {
      const current = rows.get(record.id);
      if (!current || current.deletedAt || (current.version ?? 1) !== record.version - 1) throw new Error('version_conflict');
      rows.set(record.id, clone(record));
      return clone(record);
    },
    softDeleteAdjustment: async (input) => {
      const current = rows.get(input.id);
      if (!current || current.deletedAt || (current.version ?? 1) !== input.expectedVersion) throw new Error('version_conflict');
      rows.set(input.id, {
        ...current, deletedAt: input.deletedAt, deletedBy: input.actor, version: input.expectedVersion + 1,
        history: [...current.history, input.historyEntry],
      });
      return { id: input.id, deletedAt: input.deletedAt, deletedBy: input.actor, version: input.expectedVersion + 1 };
    },
    readSettings: async () => createDefaultAdjustmentSettings(),
    writeSettings: async (settings) => settings,
    readSlipCatalogDocument: async () => null,
    hasSlipCatalogDocument: async () => false,
    saveSlipCatalogDocument: async () => {},
    listSlipCatalogVersions: async () => [],
    readSlipCatalogVersion: async () => null,
    readSlipCatalogSnapshot: async () => null,
    countSlipUsageByOptionKey: async () => ({}),
  };
}

const opArb = fc.record({
  type: fc.constantFrom('create', 'update', 'approve', 'reject', 'delete'),
  who: fc.constantFrom('staff', 'staff2', 'lead', 'admin'),
  target: fc.nat({ max: 5 }),
  staleVersion: fc.boolean(),
  text: fc.string({ maxLength: 20 }),
});

async function attempt(run) {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    return { ok: false, status: error?.statusCode, code: error?.code };
  }
}

describe('Property 8: vòng đời phiếu điểm KPI và quyền máy chủ', () => {
  it('giữ bất biến qua mọi chuỗi thao tác', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { minLength: 1, maxLength: 20 }), async (ops) => {
        const store = createMemoryStore();
        const service = new KpiAdjustmentsService({ listAdjustments: async () => [] }, store, READERS);
        const ids = [];

        for (const op of ops) {
          const user = ACTORS[op.who];
          if (op.type === 'create') {
            const created = await service.createAdjustment(user, { optionKey: 'support_misc', month: '2026-11', quantity: 1, staffName: STAFF_NAME_OF[op.who], note: op.text.trim() || 'hỗ trợ' });
            expect(created.createdBy).toBe(user.username);
            expect(created.version).toBe(1);
            ids.push(created.id);
            continue;
          }
          if (!ids.length) continue;

          const id = ids[op.target % ids.length];
          const before = store.rows.get(id);
          const beforeAll = store.snapshot();
          const deleted = Boolean(before.deletedAt);
          const own = before.createdBy === user.username;
          const canApprove = Boolean(user.permissions.adjustApprove);
          const expectedVersion = op.staleVersion ? before.version + 7 : before.version;

          let outcome;
          if (op.type === 'update') {
            outcome = await attempt(() => service.updateAdjustment(user, id, { note: op.text, expectedVersion }));
          } else if (op.type === 'delete') {
            outcome = await attempt(() => service.deleteAdjustment(user, id, { expectedVersion }));
          } else {
            const status = op.type === 'approve' ? 'approved' : 'rejected';
            outcome = await attempt(() => service.changeStatus(user, id, { status, reason: op.text, expectedVersion }));
          }
          const after = store.rows.get(id);

          // Lỗi không làm đổi store.
          if (!outcome.ok) expect(store.snapshot()).toBe(beforeAll);
          // Người tạo không bao giờ đổi; phiên bản tăng đúng 1 mỗi lần ghi thành công.
          expect(after.createdBy).toBe(before.createdBy);
          expect([before.version, before.version + 1]).toContain(after.version);
          if (after.version === before.version) expect(JSON.stringify(after)).toBe(JSON.stringify(before));
          // Phiếu đã xóa: không thao tác nào thành công. Thiếu quyền duyệt thì 403 (kiểm quyền trước khi đọc phiếu), còn lại 404.
          if (deleted) {
            const statusOp = op.type === 'approve' || op.type === 'reject';
            expect(outcome).toMatchObject({ ok: false, status: statusOp && !canApprove ? 403 : 404 });
            continue;
          }

          if (op.type === 'approve' || op.type === 'reject') {
            // Không có quyền duyệt hoặc tự duyệt phiếu của mình: luôn 403.
            if (!canApprove || own) expect(outcome).toMatchObject({ ok: false, status: 403 });
            // Đổi trạng thái không bao giờ đổi ghi chú của người tạo.
            expect(after.note).toBe(before.note);
            if (outcome.ok && after.version > before.version) {
              expect(after.status).toBe(op.type === 'approve' ? 'approved' : 'rejected');
              expect(after.history.at(-1)).toMatchObject({ action: `status.${after.status}`, detail: op.text.trim(), actor: user.username });
            }
          }
          if (op.type === 'delete') {
            const allowed = canApprove || (own && (before.status === 'pending' || before.status === 'rejected'));
            if (!allowed) expect(outcome).toMatchObject({ ok: false, status: 403, code: 'delete_forbidden' });
            else if (op.staleVersion) expect(outcome).toMatchObject({ ok: false, status: 409 });
            else {
              expect(outcome.ok).toBe(true);
              expect(after.deletedAt).toBeTruthy();
              expect(after.deletedBy).toBe(user.username);
            }
          }
          if (op.type === 'update' && op.staleVersion) expect(outcome).toMatchObject({ ok: false, status: 409 });
        }

        // Đọc theo mã không bao giờ trả phiếu đã xóa.
        for (const id of ids) {
          const read = await store.readAdjustmentById(id);
          expect(read === null).toBe(Boolean(store.rows.get(id).deletedAt));
        }
      }),
      { numRuns: 100 },
    );
  });
});
