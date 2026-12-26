import { describe, expect, it, vi } from 'vitest';

import { KpiAdjustmentsService } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts';
import { createDefaultAdjustmentSettings } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsStore.ts';
import { ROSTER, LEAD, MANAGER, STAFF_HA } from './helpers/slipFixtures.js';
import { slipCatalogStoreStub } from './helpers/slipCatalogStoreStub.js';

// v4-save-paths 5.6: đổi trạng thái riêng (KT-01), xóa mềm (QĐ-01, QĐ-02), chặn tự duyệt (QĐ-03), expectedVersion.
// kpi-adjustments-upgrade A3: service ghi qua slipRules/slipPoints, body không còn status/teamName/unitPoints.
const localActor = (username, permissions, memberName = null) => ({
  username, role: 'staff', name: username, permissions, memberId: null, memberName, teamId: null, teamName: null,
});
const STAFF = localActor('nv.lan', { adjustSubmit: true }, 'Đặng Thu Hà');
const OTHER_STAFF = localActor('nv.hoa', { adjustSubmit: true }, 'Nguyễn Xuân Hòa');

function seed(overrides = {}) {
  return {
    id: 'adj-1', category: 'support_misc', month: '2026-11', status: 'pending', staffName: 'Đặng Thu Hà', teamName: 'Team 1',
    quantity: 1, unitPoints: 0.1, totalPoints: 0.1, references: [], note: 'Ghi chú gốc',
    createdAt: '2026-11-24T02:00:00.000Z', createdBy: 'nv.lan', updatedAt: '2026-11-24T02:00:00.000Z', updatedBy: 'nv.lan',
    history: [], version: 2, ...overrides,
  };
}

function createStore(initial = [], settingsPatch = {}) {
  const rows = new Map(initial.map((row) => [row.id, structuredClone(row)]));
  const settings = { ...createDefaultAdjustmentSettings(), ...settingsPatch };
  const store = {
    rows,
    readAdjustmentById: vi.fn(async (id) => {
      const row = rows.get(id);
      return row && !row.deletedAt ? structuredClone(row) : null;
    }),
    createAdjustment: vi.fn(async (record) => {
      rows.set(record.id, structuredClone(record));
      return structuredClone(record);
    }),
    updateAdjustment: vi.fn(async (record) => {
      const current = rows.get(record.id);
      if (!current || current.deletedAt || (current.version ?? 1) !== record.version - 1) throw new Error('version_conflict');
      rows.set(record.id, structuredClone(record));
      return structuredClone(record);
    }),
    softDeleteAdjustment: vi.fn(async (input) => {
      const current = rows.get(input.id);
      if (!current || current.deletedAt || (current.version ?? 1) !== input.expectedVersion) throw new Error('version_conflict');
      rows.set(input.id, { ...current, deletedAt: input.deletedAt, deletedBy: input.actor, version: input.expectedVersion + 1 });
      return { id: input.id, deletedAt: input.deletedAt, deletedBy: input.actor, version: input.expectedVersion + 1 };
    }),
    readSettings: vi.fn(async () => structuredClone(settings)),
    writeSettings: vi.fn(async (next) => next),
    runInTransaction: vi.fn(async (work) => {
      const snapshot = new Map([...rows.entries()].map(([id, row]) => [id, structuredClone(row)]));
      try {
        return await work(store);
      } catch (error) {
        rows.clear();
        for (const [id, row] of snapshot) rows.set(id, row);
        throw error;
      }
    }),
    ...slipCatalogStoreStub(() => [...rows.values()]),
  };
  return store;
}

function createReaders(declarations = []) {
  return {
    readRoster: async () => ROSTER,
    readDeclarations: async () => declarations,
    now: () => new Date('2026-12-04T03:00:00Z'),
  };
}

const createService = (store, declarations = []) =>
  new KpiAdjustmentsService(
    {
      listAdjustments: async (filters = {}) => {
        const rows = [...store.rows.values()].filter((row) => !row.deletedAt);
        return filters.month ? rows.filter((row) => row.month === filters.month) : rows;
      },
    },
    store,
    createReaders(declarations),
  );

describe('KpiAdjustmentsService.changeStatus', () => {
  it('chặn người tạo tự duyệt, kể cả khác chữ hoa/thường', async () => {
    const store = createStore([seed({ createdBy: 'TP.Minh' })]);
    await expect(createService(store).changeStatus(LEAD, 'adj-1', { status: 'approved' })).rejects.toMatchObject({
      statusCode: 403, code: 'self_approval_forbidden', message: 'Bạn không thể tự duyệt phiếu do mình tạo.',
    });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('từ chối kèm lý do: ghi chú gốc giữ nguyên, lý do nằm trong lịch sử, phiên bản tăng 1', async () => {
    const store = createStore([seed()]);
    const result = await createService(store).changeStatus(LEAD, 'adj-1', { status: 'rejected', reason: 'Thiếu chứng từ', expectedVersion: 2 });

    expect(result).toMatchObject({ status: 'rejected', note: 'Ghi chú gốc', version: 3, rejectedBy: 'tp.minh', createdBy: 'nv.lan' });
    expect(result.history.at(-1)).toMatchObject({ action: 'status.rejected', detail: 'Thiếu chứng từ', actor: 'tp.minh' });
    expect(store.rows.get('adj-1').version).toBe(3);
  });

  it('trạng thái không đổi thì không ghi', async () => {
    const store = createStore([seed({ status: 'approved', approvedBy: 'tp.hoa' })]);
    const result = await createService(store).changeStatus(LEAD, 'adj-1', { status: 'approved' });
    expect(result.status).toBe('approved');
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('expectedVersion cũ: 409', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).changeStatus(LEAD, 'adj-1', { status: 'approved', expectedVersion: 1 })).rejects.toMatchObject({
      statusCode: 409, code: 'version_conflict',
    });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('không có quyền duyệt: 403', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).changeStatus(OTHER_STAFF, 'adj-1', { status: 'rejected' })).rejects.toMatchObject({
      statusCode: 403, code: 'forbidden', message: 'Bạn không có quyền duyệt phiếu điểm.',
    });
  });

  it('phiếu không có hoặc đã xóa: 404', async () => {
    const store = createStore([seed({ deletedAt: '2026-11-24T03:00:00.000Z' })]);
    await expect(createService(store).changeStatus(LEAD, 'adj-1', { status: 'approved' })).rejects.toMatchObject({
      statusCode: 404, code: 'not_found', message: 'Không tìm thấy phiếu điểm.',
    });
    await expect(createService(store).changeStatus(LEAD, 'khong-co', { status: 'approved' })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('KpiAdjustmentsService.deleteAdjustment', () => {
  const FORBIDDEN = { statusCode: 403, code: 'delete_forbidden', message: 'Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt hoặc bị từ chối.' };

  it('người tạo xóa phiếu của mình khi còn chờ duyệt', async () => {
    const store = createStore([seed()]);
    const result = await createService(store).deleteAdjustment(STAFF, 'adj-1', { expectedVersion: 2 });

    expect(result).toMatchObject({ id: 'adj-1', deletedBy: 'nv.lan', version: 3 });
    const input = store.softDeleteAdjustment.mock.calls[0][0];
    expect(input).toMatchObject({ id: 'adj-1', actor: 'nv.lan', expectedVersion: 2 });
    expect(input.historyEntry).toMatchObject({ action: 'delete', actor: 'nv.lan' });
    expect(input.deletedAt).toBe(input.historyEntry.ts);
  });

  it('người tạo không xóa được phiếu đã duyệt', async () => {
    const store = createStore([seed({ status: 'approved' })]);
    await expect(createService(store).deleteAdjustment(STAFF, 'adj-1', {})).rejects.toMatchObject(FORBIDDEN);
    expect(store.softDeleteAdjustment).not.toHaveBeenCalled();
  });

  it('nhân viên không xóa được phiếu của người khác', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).deleteAdjustment(OTHER_STAFF, 'adj-1', {})).rejects.toMatchObject(FORBIDDEN);
  });

  it('người có quyền duyệt xóa được phiếu đã duyệt của người khác', async () => {
    const store = createStore([seed({ status: 'approved' })]);
    await expect(createService(store).deleteAdjustment(LEAD, 'adj-1', {})).resolves.toMatchObject({ id: 'adj-1', deletedBy: 'tp.minh' });
  });

  it('expectedVersion cũ: 409; store báo lệch phiên bản: 409', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).deleteAdjustment(LEAD, 'adj-1', { expectedVersion: 1 })).rejects.toMatchObject({ statusCode: 409 });
    store.softDeleteAdjustment.mockRejectedValueOnce(new Error('version_conflict'));
    await expect(createService(store).deleteAdjustment(LEAD, 'adj-1', {})).rejects.toMatchObject({ statusCode: 409, code: 'version_conflict' });
  });
});

// === A3: S1 đến S17 của design 3.6 ===

describe('A3 S1-S8: tạo phiếu qua luật mới', () => {
  it("S1: LEAD tạo cancel_staff cho 'Hà bé': duyệt ngay, đúng người, lịch sử kép", async () => {
    const store = createStore();
    const result = await createService(store).createAdjustment(LEAD, {
      optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['106712345670'], note: 'Huỷ tờ khai sai',
    });

    expect(result).toMatchObject({
      status: 'approved',
      approvedBy: 'tp.minh',
      createdBy: 'tp.minh',
      staffName: 'Đặng Thu Hà',
      teamName: 'Team 1',
    });
    expect(result.history.map((entry) => entry.action)).toEqual(['create', 'status.approved']);
  });

  it('S2: STAFF_HA tạo phiếu khi duyệt tự động tắt: chờ duyệt, lịch sử một dòng', async () => {
    const store = createStore();
    const result = await createService(store).createAdjustment(STAFF_HA, {
      optionKey: 'support_misc', month: '2026-11', quantity: 1, note: 'Hỗ trợ xếp hàng cuối tuần',
    });

    expect(result).toMatchObject({ status: 'pending', createdBy: 'ha.dt', staffName: 'Đặng Thu Hà' });
    expect(result.history.map((entry) => entry.action)).toEqual(['create']);
  });

  it("S3: STAFF_HA tạo phiếu khi duyệt tự động bật: duyệt ngay, người duyệt là ql.an, chi tiết 'Duyệt tự động'", async () => {
    const store = createStore([], {
      autoApprove: { enabled: true, note: null, updatedAt: '2026-12-01T00:00:00.000Z', updatedBy: 'ql.an' },
    });
    const result = await createService(store).createAdjustment(STAFF_HA, {
      optionKey: 'support_misc', month: '2026-11', quantity: 1, note: 'Hỗ trợ xếp hàng cuối tuần',
    });

    expect(result).toMatchObject({ status: 'approved', approvedBy: 'ql.an' });
    expect(result.history.at(-1)).toMatchObject({ action: 'status.approved', detail: 'Duyệt tự động' });
  });

  it('S4: body gửi status, unitPoints, teamName từ STAFF_HA: bị bỏ qua, máy chủ tự tính', async () => {
    const store = createStore();
    const result = await createService(store).createAdjustment(STAFF_HA, {
      optionKey: 'support_misc', month: '2026-11', quantity: 1, note: 'Hỗ trợ xếp hàng',
      status: 'approved', unitPoints: 50, teamName: 'X',
    });

    expect(result).toMatchObject({ status: 'pending', unitPoints: 0.1, teamName: 'Team 1' });
    expect(result.approvedBy).toBeFalsy();
  });

  it('S5: LEAD chấm teamwork cho Hà hai lần trong 2026-11: lần hai 409 duplicate_grade', async () => {
    const store = createStore();
    const service = createService(store);
    await service.createAdjustment(LEAD, { optionKey: 'teamwork', month: '2026-11', staffName: 'Hà bé', grade: 5 });

    await expect(
      service.createAdjustment(LEAD, { optionKey: 'teamwork', month: '2026-11', staffName: 'Hà bé', grade: 5 }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'duplicate_grade' });
  });

  it('S6: như S5 nhưng phiếu đầu đã bị từ chối: lần hai được chấp nhận', async () => {
    const store = createStore([
      seed({ id: 'adj-grade', category: 'teamwork', staffName: 'Đặng Thu Hà', month: '2026-11', status: 'rejected' }),
    ]);
    const result = await createService(store).createAdjustment(LEAD, {
      optionKey: 'teamwork', month: '2026-11', staffName: 'Hà bé', grade: 5,
    });

    expect(result).toMatchObject({ category: 'teamwork', status: 'approved' });
  });

  it('S7: tạo phiếu gắn tờ khai khớp dữ liệu: chụp công ty và MST', async () => {
    const declarations = [
      { so_tk: '106712345670', cong_ty: 'Công ty A', mst: '0106031470', date: '2026-11-05', nhan_vien: 'Đặng Thu Hà', deleted_at: null },
    ];
    const store = createStore();
    const result = await createService(store, declarations).createAdjustment(LEAD, {
      optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['106712345670'], note: 'Huỷ tờ khai sai',
    });

    expect(result).toMatchObject({ companyName: 'Công ty A', taxCode: '0106031470' });
  });

  it('S8: tờ khai không có trong dữ liệu: vẫn tạo được, không có công ty', async () => {
    const store = createStore();
    const result = await createService(store).createAdjustment(LEAD, {
      optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['106712345670'], note: 'Huỷ tờ khai sai',
    });

    expect(result).toMatchObject({ status: 'approved' });
    expect(result.companyName).toBeFalsy();
  });

  it('tờ khai đã xoá khỏi danh sách vẫn được chụp công ty và MST (design 3.5 bước 5 không loại tờ khai đã xoá)', async () => {
    // Form cho phép chọn tờ khai đã xoá (lookup trả deleted: true, gắn nhãn "đã xoá khỏi danh sách"),
    // nên bước chụp công ty phải tìm cả trong các dòng đã xoá.
    const declarations = [
      { so_tk: '106712345670', cong_ty: 'Công ty Đã Xoá', mst: '0106999999', date: '2026-11-05', deleted_at: '2026-11-20T00:00:00.000Z' },
    ];
    const store = createStore();
    const result = await createService(store, declarations).createAdjustment(LEAD, {
      optionKey: 'cancel_staff', month: '2026-11', staffName: 'Hà bé', references: ['106712345670'], note: 'Huỷ tờ khai sai',
    });

    expect(result).toMatchObject({ companyName: 'Công ty Đã Xoá', taxCode: '0106999999' });
  });

  it('nhân viên chưa gắn hồ sơ Tổ đội tự tạo phiếu: 403 no_linked_member', async () => {
    const store = createStore();
    const noLink = localActor('nv.moi', { adjustSubmit: true }, null);
    await expect(
      createService(store).createAdjustment(noLink, { optionKey: 'support_misc', month: '2026-11', quantity: 1, note: 'x' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'no_linked_member' });
  });
});

describe('A3 S9-S14: sửa phiếu qua luật mới', () => {
  it('S9: STAFF_HA sửa phiếu bị từ chối của mình, duyệt tự động tắt: về chờ duyệt, xoá dấu từ chối, phiên bản +1', async () => {
    const store = createStore([
      seed({
        createdBy: 'ha.dt', status: 'rejected',
        rejectedAt: '2026-11-25T01:00:00.000Z', rejectedBy: 'tp.minh',
        history: [{ action: 'create', actor: 'ha.dt', detail: '', ts: '2026-11-24T02:00:00.000Z' }],
      }),
    ]);
    const result = await createService(store).updateAdjustment(STAFF_HA, 'adj-1', { note: 'Ghi chú đã sửa' });

    expect(result).toMatchObject({ status: 'pending', note: 'Ghi chú đã sửa', version: 3 });
    expect(result.rejectedAt).toBeFalsy();
    expect(result.rejectedBy).toBeFalsy();
    expect(result.history.map((entry) => entry.action).slice(-2)).toEqual(['update', 'status.pending']);
  });

  it('S10: STAFF_HA sửa phiếu đã duyệt của mình: 403 edit_forbidden', async () => {
    const store = createStore([seed({ createdBy: 'ha.dt', status: 'approved' })]);
    await expect(
      createService(store).updateAdjustment(STAFF_HA, 'adj-1', { note: 'x' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'edit_forbidden' });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('S11: STAFF_HA sửa phiếu do người khác tạo: 403 edit_forbidden', async () => {
    const store = createStore([seed({ createdBy: 'hoa.nx' })]);
    await expect(
      createService(store).updateAdjustment(STAFF_HA, 'adj-1', { note: 'x' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'edit_forbidden' });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('S12: LEAD sửa phiếu bị từ chối: thành đã duyệt, người duyệt là LEAD', async () => {
    const store = createStore([
      seed({
        createdBy: 'ha.dt', status: 'rejected',
        rejectedAt: '2026-11-25T01:00:00.000Z', rejectedBy: 'ql.an',
      }),
    ]);
    const result = await createService(store).updateAdjustment(LEAD, 'adj-1', { note: 'Ghi chú mới' });

    expect(result).toMatchObject({ status: 'approved', approvedBy: 'tp.minh' });
    expect(result.rejectedAt).toBeFalsy();
    expect(result.rejectedBy).toBeFalsy();
  });

  it('S13: LEAD sửa phiếu đã duyệt (đổi số lượng): vẫn đã duyệt, ngày duyệt không đổi, điểm tính lại', async () => {
    const approvedAt = '2026-11-24T02:30:00.000Z';
    const store = createStore([
      seed({ createdBy: 'tp.minh', status: 'approved', approvedAt, approvedBy: 'tp.minh' }),
    ]);
    const result = await createService(store).updateAdjustment(LEAD, 'adj-1', { quantity: 3 });

    expect(result).toMatchObject({ status: 'approved', quantity: 3, totalPoints: 0.3 });
    expect(result.approvedAt).toBe(approvedAt);
  });

  it('S14: sửa với phiên bản cũ: 409 version_conflict và không ghi', async () => {
    const store = createStore([seed({ createdBy: 'ha.dt' })]);
    await expect(
      createService(store).updateAdjustment(STAFF_HA, 'adj-1', { note: 'x', expectedVersion: 1 }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'version_conflict' });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('sửa phiếu không gửi tháng hay nhân viên: giữ nguyên giá trị cũ của phiếu', async () => {
    const store = createStore([seed({ createdBy: 'ha.dt' })]);
    const result = await createService(store).updateAdjustment(STAFF_HA, 'adj-1', { note: 'Chỉ sửa ghi chú' });

    expect(result).toMatchObject({ month: '2026-11', staffName: 'Đặng Thu Hà', teamName: 'Team 1', note: 'Chỉ sửa ghi chú' });
  });

  it('sửa phiếu chấm điểm chỉ gửi ghi chú: giữ nguyên mức đã chấm, không lỗi invalid_grade', async () => {
    // Merge của design 3.5: trường không gửi giữ giá trị hiện có — grade của phiếu chấm nằm ở unitPoints.
    const store = createStore([
      seed({
        createdBy: 'ha.dt', status: 'pending', category: 'teamwork',
        quantity: 1, unitPoints: 5, totalPoints: 5, note: 'Ghi chú gốc',
      }),
    ]);
    const result = await createService(store).updateAdjustment(STAFF_HA, 'adj-1', { note: 'Bổ sung lý do' });

    expect(result).toMatchObject({ category: 'teamwork', quantity: 1, unitPoints: 5, totalPoints: 5, note: 'Bổ sung lý do' });
  });
});

describe('A3 S15-S17: duyệt, từ chối, xoá qua luật mới', () => {
  it('S15: từ chối với lý do trắng: 400 reason_required và không ghi', async () => {
    const store = createStore([seed()]);
    await expect(
      createService(store).changeStatus(LEAD, 'adj-1', { status: 'rejected', reason: '  ' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'reason_required' });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('S16: STAFF_HA xoá được phiếu bị từ chối của mình', async () => {
    const store = createStore([seed({ createdBy: 'ha.dt', status: 'rejected' })]);
    await expect(createService(store).deleteAdjustment(STAFF_HA, 'adj-1', {})).resolves.toMatchObject({
      id: 'adj-1', deletedBy: 'ha.dt',
    });
  });

  it('S17: STAFF_HA xoá phiếu đã duyệt của mình: 403 delete_forbidden', async () => {
    const store = createStore([seed({ createdBy: 'ha.dt', status: 'approved' })]);
    await expect(createService(store).deleteAdjustment(STAFF_HA, 'adj-1', {})).rejects.toMatchObject({
      statusCode: 403, code: 'delete_forbidden',
    });
    expect(store.softDeleteAdjustment).not.toHaveBeenCalled();
  });
});

describe('KpiAdjustmentsService tạo và sửa (hành vi cũ còn giữ)', () => {
  it('tạo phiếu lưu người tạo', async () => {
    const store = createStore();
    const result = await createService(store).createAdjustment(STAFF, {
      optionKey: 'support_misc', month: '2026-11', quantity: 1, note: 'Hỗ trợ xếp hàng',
    });
    expect(result).toMatchObject({ createdBy: 'nv.lan', updatedBy: 'nv.lan', status: 'pending', version: 1 });
    expect(store.createAdjustment.mock.calls[0][0].history[0]).toMatchObject({ action: 'create', actor: 'nv.lan' });
    expect(store.createAdjustment.mock.calls[0][0].history[0].ts).toBeTruthy();
  });

  it('người duyệt sửa phiếu đã duyệt của chính mình (trạng thái không đổi) không bị chặn', async () => {
    const store = createStore([seed({
      status: 'approved', createdBy: 'tp.minh', approvedBy: 'tp.hoa', approvedAt: '2026-11-24T02:30:00.000Z',
    })]);
    const result = await createService(store).updateAdjustment(LEAD, 'adj-1', { status: 'approved', note: 'Sửa ghi chú' });
    expect(result).toMatchObject({ status: 'approved', note: 'Sửa ghi chú', version: 3, createdBy: 'tp.minh' });
  });

  it('PATCH với expectedVersion cũ: 409', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).updateAdjustment(STAFF, 'adj-1', { note: 'x', expectedVersion: 1 })).rejects.toMatchObject({
      statusCode: 409, code: 'version_conflict',
    });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('body status bị bỏ qua khi sửa: phiếu chờ duyệt vẫn chờ duyệt, không có bản ghi từ chối', async () => {
    const store = createStore([seed()]);
    const result = await createService(store).updateAdjustment(STAFF, 'adj-1', { status: 'rejected', note: 'Ghi chú mới' });
    expect(result.status).toBe('pending');
    expect(result.note).toBe('Ghi chú mới');
    expect(result.history.find((entry) => entry.action === 'status.rejected')).toBeUndefined();
  });
});

describe('KpiAdjustmentsService kiểm loại điểm (lỗi có sẵn, lộ ra khi client gọi API)', () => {
  // Cài đặt trên máy chủ chỉ chứa các loại đã được chỉnh; loại chưa chỉnh vẫn là loại hợp lệ.
  const withSettings = () => {
    const store = createStore();
    store.readSettings.mockResolvedValue({
      ...createDefaultAdjustmentSettings(),
      categories: { support_misc: { defaultMode: 'dynamic' } },
    });
    return store;
  };

  it('nhận loại điểm hợp lệ dù cài đặt chưa có mục cho loại đó', async () => {
    const result = await createService(withSettings()).createAdjustment(STAFF, {
      optionKey: 'support_misc', month: '2026-11', quantity: 1, note: 'Hỗ trợ xếp hàng',
    });
    expect(result).toMatchObject({ category: 'support_misc' });
  });

  it('vẫn từ chối loại điểm không tồn tại', async () => {
    await expect(
      createService(withSettings()).createAdjustment(STAFF, { optionKey: 'loai_khong_co', month: '2026-11' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'invalid_type', message: 'Loại phiếu không hợp lệ.' });
    await expect(
      createService(createStore()).createAdjustment(STAFF, { category: 'loai_khong_co', month: '2026-11' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'invalid_type' });
  });
});

// kpi-adjustments-upgrade A6 (design 4.5): POST /grades — chấm điểm cả tổ.
describe('KpiAdjustmentsService.saveGrades', () => {
  const gradeSeed = (over = {}) => seed({
    id: 'g-live', category: 'teamwork', month: '2026-11', status: 'approved',
    staffName: 'Nguyễn Xuân Hòa', teamName: 'Team 1', quantity: 1, unitPoints: 10, totalPoints: 10,
    note: '', createdBy: 'ql.an', ...over,
  });

  it('nguoi chi co quyen de xuat: 403 forbidden, khong viet gi', async () => {
    const store = createStore();
    await expect(
      createService(store).saveGrades(STAFF, { month: '2026-11', entries: [{ staffName: 'Đặng Thu Hà', category: 'teamwork', grade: 5 }] }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'forbidden' });
    expect(store.createAdjustment).not.toHaveBeenCalled();
  });

  it('mot dong khong hop le: 400 invalid_request va khong viet gi du dong khac hop le', async () => {
    const store = createStore();
    const body = {
      month: '2026-11',
      entries: [
        { staffName: 'Đặng Thu Hà', category: 'teamwork', grade: 5 },
        { staffName: 'Người Lạ', category: 'teamwork', grade: 5 },
      ],
    };
    await expect(createService(store).saveGrades(MANAGER, body)).rejects.toMatchObject({
      statusCode: 400, code: 'invalid_request', message: 'Dòng 2: không tìm thấy nhân viên "Người Lạ" ở trang Tổ đội.',
    });
    expect(store.createAdjustment).not.toHaveBeenCalled();
    expect(store.updateAdjustment).not.toHaveBeenCalled();
    expect(store.softDeleteAdjustment).not.toHaveBeenCalled();
  });

  it('body hon hop: dem dung bon so va kho giu phieu mong doi', async () => {
    const store = createStore([gradeSeed()]);
    const result = await createService(store).saveGrades(MANAGER, {
      month: '2026-11',
      entries: [
        { staffName: 'Đặng Thu Hà', category: 'teamwork', grade: 5 },
        { staffName: 'Nguyễn Xuân Hòa', category: 'teamwork', grade: 5 },
        { staffName: 'Phạm Thu Trang', category: 'teamwork', grade: null },
        { staffName: 'Đặng Thu Hà', category: 'coworker_attitude', grade: null },
      ],
    });
    // unchanged = 2: cả hai dòng grade null đều không có phiếu sống nên đều skip (bảng 4.5).
    expect(result).toEqual({ created: 1, updated: 1, deleted: 0, unchanged: 2 });
    expect(store.createAdjustment).toHaveBeenCalledTimes(1);
    const created = store.createAdjustment.mock.calls[0][0];
    expect(created).toMatchObject({
      category: 'teamwork', month: '2026-11', status: 'approved',
      staffName: 'Đặng Thu Hà', teamName: 'Team 1',
      quantity: 1, unitPoints: 5, totalPoints: 5,
      createdBy: 'ql.an', approvedBy: 'ql.an', version: 1,
    });
    expect(created.history.map((h) => h.action)).toEqual(['create', 'status.approved']);
    expect(created.history[1]).toMatchObject({ actor: 'ql.an', detail: 'Chấm điểm cả tổ' });
    const updated = store.rows.get('g-live');
    expect(updated).toMatchObject({ status: 'approved', unitPoints: 5, totalPoints: 5, version: 3 });
    expect(updated.history.at(-1)).toMatchObject({ action: 'update', detail: 'Chấm điểm cả tổ' });
  });

  it('phieu cho duyet duoc cham lai: them muc status.approved sau update', async () => {
    const store = createStore([gradeSeed({ status: 'pending', version: 1 })]);
    const result = await createService(store).saveGrades(MANAGER, {
      month: '2026-11',
      entries: [{ staffName: 'Nguyễn Xuân Hòa', category: 'teamwork', grade: -5 }],
    });
    expect(result).toEqual({ created: 0, updated: 1, deleted: 0, unchanged: 0 });
    const updated = store.rows.get('g-live');
    expect(updated).toMatchObject({ status: 'approved', unitPoints: -5, totalPoints: -5, approvedBy: 'ql.an' });
    expect(updated.history.map((h) => h.action)).toEqual(['update', 'status.approved']);
  });

  it('grade null tren phieu song: xoa mem nhu deleteAdjustment', async () => {
    const store = createStore([gradeSeed({ version: 2 })]);
    const result = await createService(store).saveGrades(MANAGER, {
      month: '2026-11',
      entries: [{ staffName: 'Nguyễn Xuân Hòa', category: 'teamwork', grade: null }],
    });
    expect(result).toEqual({ created: 0, updated: 0, deleted: 1, unchanged: 0 });
    expect(store.softDeleteAdjustment).toHaveBeenCalledTimes(1);
    expect(store.rows.get('g-live').deletedAt).toBeTruthy();
  });

  it('K03: hai người cùng mở phiên bản 2; B lưu 10 rồi A lưu 0 với phiên bản cũ thì 409, không thành bản thứ 3', async () => {
    const store = createStore([gradeSeed({ unitPoints: 5, totalPoints: 5, version: 2 })]);
    const service = createService(store);
    await service.saveGrades(MANAGER, {
      month: '2026-11',
      entries: [{ staffName: 'Nguyễn Xuân Hòa', category: 'teamwork', grade: 10, expectedVersion: 2 }],
    });
    expect(store.rows.get('g-live')).toMatchObject({ totalPoints: 10, version: 3 });

    await expect(service.saveGrades(MANAGER, {
      month: '2026-11',
      entries: [{ staffName: 'Nguyễn Xuân Hòa', category: 'teamwork', grade: 0, expectedVersion: 2 }],
    })).rejects.toMatchObject({
      statusCode: 409,
      code: 'version_conflict',
    });
    expect(store.rows.get('g-live')).toMatchObject({ totalPoints: 10, version: 3 });
  });

  it('K03: lỗi giữa lô thì hoàn tác cả đợt, không để ô đầu đã ghi', async () => {
    const store = createStore([
      gradeSeed({ id: 'g-a', staffName: 'Nguyễn Xuân Hòa', unitPoints: 5, totalPoints: 5, version: 2 }),
      gradeSeed({ id: 'g-b', staffName: 'Đặng Thu Hà', unitPoints: 5, totalPoints: 5, version: 2 }),
    ]);
    store.updateAdjustment
      .mockImplementationOnce(async (record) => {
        store.rows.set(record.id, structuredClone(record));
        return structuredClone(record);
      })
      .mockImplementationOnce(async () => {
        throw new Error('disk_full');
      });

    await expect(createService(store).saveGrades(MANAGER, {
      month: '2026-11',
      entries: [
        { staffName: 'Nguyễn Xuân Hòa', category: 'teamwork', grade: 10, expectedVersion: 2 },
        { staffName: 'Đặng Thu Hà', category: 'teamwork', grade: 10, expectedVersion: 2 },
      ],
    })).rejects.toThrow(/disk_full/);

    expect(store.rows.get('g-a')).toMatchObject({ totalPoints: 5, version: 2 });
    expect(store.rows.get('g-b')).toMatchObject({ totalPoints: 5, version: 2 });
  });
});

// kpi-adjustments-upgrade A7 (design 4.6): POST /import/preview va /import/commit.
describe('KpiAdjustmentsService.previewImport/commitImport', () => {
  const importRow = (over = {}) => ({
    row: 1, staff: 'Đặng Thu Hà', type: 'Tinh thần hoạt động nhóm', month: '11/2026', grade: '5', ...over,
  });

  it('preview: file hon hop dem dung valid invalid va khong viet gi', async () => {
    const store = createStore();
    const result = await createService(store).previewImport(MANAGER, {
      rows: [importRow(), { ...importRow({ row: 2, type: 'lạ' }) }],
    });
    expect(result.valid).toBe(1);
    expect(result.invalid).toBe(1);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[1]).toMatchObject({ ok: false, message: 'Không nhận ra loại phiếu "lạ".' });
    expect(store.createAdjustment).not.toHaveBeenCalled();
  });

  it('commit nguoi duyet: tao phieu approved, create detail nhap tu excel noi voi ghi chu', async () => {
    const store = createStore();
    const result = await createService(store).commitImport(MANAGER, {
      rows: [importRow({ note: 'Tháng tốt' }), { ...importRow({ row: 2, type: 'lạ' }) }],
    });
    expect(result.created).toBe(1);
    expect(result.skipped).toEqual([{ row: 2, message: 'Không nhận ra loại phiếu "lạ".' }]);
    const created = store.createAdjustment.mock.calls[0][0];
    expect(created).toMatchObject({ status: 'approved', staffName: 'Đặng Thu Hà', totalPoints: 5, createdBy: 'ql.an' });
    expect(created.history[0]).toMatchObject({ action: 'create', detail: 'Nhập từ Excel (dòng 1). Tháng tốt' });
    expect(created.history[1]).toMatchObject({ action: 'status.approved', detail: 'Người duyệt nhập, có hiệu lực ngay' });
  });

  it('commit khong ghi chu: create detail chi co tieu de nhap', async () => {
    const store = createStore();
    await createService(store).commitImport(MANAGER, { rows: [importRow()] });
    expect(store.createAdjustment.mock.calls[0][0].history[0].detail).toBe('Nhập từ Excel (dòng 1)');
  });

  it('commit nguoi de xuat khong auto-approve: phieu cho duyet', async () => {
    const store = createStore();
    const result = await createService(store).commitImport(STAFF, { rows: [importRow({ staff: '' })] });
    expect(result.created).toBe(1);
    expect(store.createAdjustment.mock.calls[0][0]).toMatchObject({ status: 'pending', staffName: 'Đặng Thu Hà' });
  });

  it('commit nguoi de xuat co auto-approve: phieu approved', async () => {
    const store = createStore([], { autoApprove: { enabled: true, updatedBy: 'ql.an', note: null } });
    const result = await createService(store).commitImport(STAFF, { rows: [importRow({ staff: '' })] });
    expect(result.created).toBe(1);
    expect(store.createAdjustment.mock.calls[0][0].status).toBe('approved');
  });

  it('501 dong: 400 invalid_request dung cau va khong viet gi', async () => {
    const store = createStore();
    const rows = Array.from({ length: 501 }, (_, index) => importRow({ row: index + 1 }));
    await expect(createService(store).commitImport(MANAGER, { rows })).rejects.toMatchObject({
      statusCode: 400, code: 'invalid_request', message: 'File có quá 500 dòng. Tách thành nhiều file rồi nhập lại.',
    });
    expect(store.createAdjustment).not.toHaveBeenCalled();
    await expect(createService(store).previewImport(MANAGER, { rows })).rejects.toMatchObject({ statusCode: 400 });
  });

  it('commit sau khi du lieu doi: dong hop le luc preview thanh trung thi bo qua va bao', async () => {
    const store = createStore();
    const service = createService(store);
    const preview = await service.previewImport(MANAGER, { rows: [importRow()] });
    expect(preview.valid).toBe(1);
    // Ai do cham diem cho Ha o thang 11 trong luc nguoi dung xem preview.
    store.rows.set('race', seed({
      id: 'race', category: 'teamwork', month: '2026-11', status: 'approved',
      staffName: 'Đặng Thu Hà', quantity: 1, unitPoints: 5, totalPoints: 5,
    }));
    const result = await service.commitImport(MANAGER, { rows: [importRow()] });
    expect(result.created).toBe(0);
    expect(result.skipped).toEqual([
      { row: 1, message: 'Đặng Thu Hà đã có phiếu "Tinh thần hoạt động nhóm" của tháng 11/2026.' },
    ]);
    expect(store.createAdjustment).not.toHaveBeenCalled();
  });
});
