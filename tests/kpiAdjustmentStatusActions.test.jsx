import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useKpiAdjustmentStatusActions } from '@/components/kpi-adjustments/hooks/useKpiAdjustmentStatusActions.js';

// v4-save-paths 5.14: duyệt, từ chối, xóa (đơn lẻ và hàng loạt) chờ máy chủ xác nhận rồi mới đổi màn hình.
const storeMocks = vi.hoisted(() => ({
  getKpiAdjustments: vi.fn(),
  updateKpiAdjustmentStatus: vi.fn(),
  removeKpiAdjustment: vi.fn(),
}));

vi.mock('@/lib/store.js', async () => {
  const actual = await vi.importActual('@/lib/store.js');
  return { ...actual, ...storeMocks };
});

const SELF_APPROVAL = 'Bạn không thể tự duyệt điểm KPI do mình tạo.';
const CONFLICT = 'Điểm KPI bổ sung đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.';
const item = (id, staffName, createdBy, status = 'pending') => ({ id, staffName, month: '2026-11', createdBy, status });

function setup({ selected = [], permissions = { adjustApprove: true, adjustSubmit: true }, confirmResult = true } = {}) {
  const deps = {
    alert: vi.fn(async () => {}),
    confirm: vi.fn(async () => confirmResult),
    setAdjustments: vi.fn(),
    toggleSelection: vi.fn(),
  };
  const hook = renderHook(() =>
    useKpiAdjustmentStatusActions({
      actor: 'tp.minh',
      currentUsername: 'tp.minh',
      permissions,
      selectedAdjustments: selected,
      ...deps,
    }));
  return { ...deps, result: hook.result };
}

describe('useKpiAdjustmentStatusActions', () => {
  beforeEach(() => {
    Object.values(storeMocks).forEach((mock) => mock.mockReset());
    storeMocks.getKpiAdjustments.mockReturnValue([{ id: 'fresh' }]);
    vi.spyOn(window, 'prompt').mockImplementation(() => 'Thiếu chứng từ');
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('duyệt hàng loạt: bỏ qua phiếu do mình tạo, báo X/Y kèm lý do, phiếu chưa xử lý vẫn được chọn', async () => {
    storeMocks.updateKpiAdjustmentStatus.mockResolvedValue({});
    const { alert, result, setAdjustments, toggleSelection } = setup({
      selected: [item('a', 'Lan', 'nv.lan'), item('b', 'Minh', 'TP.Minh')],
    });
    expect(result.current.bulkApproveCount).toBe(2);

    await act(async () => { await result.current.handleBulkStatusChange('approved'); });

    expect(storeMocks.updateKpiAdjustmentStatus).toHaveBeenCalledTimes(1);
    expect(storeMocks.updateKpiAdjustmentStatus).toHaveBeenCalledWith('a', 'approved', { actor: 'tp.minh', note: '', permissions: { adjustApprove: true, adjustSubmit: true } });
    expect(alert).toHaveBeenCalledWith(`Đã duyệt 1/2 phiếu.\n• Minh – 2026-11: ${SELF_APPROVAL}`);
    expect(toggleSelection.mock.calls).toEqual([['a', false]]);
    expect(setAdjustments).toHaveBeenCalledWith([{ id: 'fresh' }]);
  });

  it('từ chối hàng loạt: gửi tuần tự từng phiếu, phiếu lỗi giữ nguyên lựa chọn và được liệt kê', async () => {
    const events = [];
    storeMocks.updateKpiAdjustmentStatus.mockImplementation(async (id) => {
      events.push(`start:${id}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      events.push(`end:${id}`);
      if (id === 'b') throw new Error(CONFLICT);
      return {};
    });
    const { alert, confirm, result, toggleSelection } = setup({
      selected: [item('a', 'Lan', 'nv.lan'), item('b', 'Hoa', 'nv.hoa'), item('c', 'Bình', 'nv.binh')],
    });

    await act(async () => { await result.current.handleBulkStatusChange('rejected'); });

    expect(confirm).toHaveBeenCalledWith('Bạn có chắc chắn muốn từ chối 3 mục điểm KPI bổ sung đã chọn?');
    expect(events).toEqual(['start:a', 'end:a', 'start:b', 'end:b', 'start:c', 'end:c']);
    expect(storeMocks.updateKpiAdjustmentStatus.mock.calls.every(([, status, options]) => status === 'rejected' && options.note === 'Thiếu chứng từ')).toBe(true);
    expect(alert).toHaveBeenCalledWith(`Đã từ chối 2/3 phiếu.\n• Hoa – 2026-11: ${CONFLICT}`);
    expect(toggleSelection.mock.calls).toEqual([['a', false], ['c', false]]);
  });

  it('hàng loạt: bấm Hủy ở hộp xác nhận thì không gửi gì (3.8)', async () => {
    const { alert, result } = setup({ selected: [item('a', 'Lan', 'nv.lan')], confirmResult: false });
    await act(async () => { await result.current.handleBulkStatusChange('approved'); });
    expect(storeMocks.updateKpiAdjustmentStatus).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it('duyệt đơn lẻ lỗi: hiện câu lỗi của máy chủ, danh sách không đổi, trả false để hộp thoại không đóng', async () => {
    storeMocks.updateKpiAdjustmentStatus.mockRejectedValue(new Error(SELF_APPROVAL));
    const { alert, result, setAdjustments } = setup();

    let ok;
    await act(async () => { ok = await result.current.handleStatusChange(item('a', 'Lan', 'nv.lan'), 'approved'); });

    expect(ok).toBe(false);
    expect(alert).toHaveBeenCalledWith(SELF_APPROVAL);
    expect(setAdjustments).not.toHaveBeenCalled();
  });

  it('từ chối đơn lẻ thành công: chỉ cập nhật danh sách sau khi máy chủ xác nhận', async () => {
    let resolveCall;
    storeMocks.updateKpiAdjustmentStatus.mockImplementation(() => new Promise((resolve) => { resolveCall = resolve; }));
    const { result, setAdjustments } = setup();

    let pending;
    act(() => { pending = result.current.handleStatusChange(item('a', 'Lan', 'nv.lan'), 'rejected', 'Sai tháng'); });
    expect(setAdjustments).not.toHaveBeenCalled();

    let ok;
    await act(async () => {
      resolveCall({});
      ok = await pending;
    });
    expect(ok).toBe(true);
    expect(storeMocks.updateKpiAdjustmentStatus).toHaveBeenCalledWith('a', 'rejected', expect.objectContaining({ note: 'Sai tháng' }));
    expect(window.prompt).not.toHaveBeenCalled();
    expect(setAdjustments).toHaveBeenCalledWith([{ id: 'fresh' }]);
  });

  it('không có quyền duyệt: câu chặn cũ, không gửi (3.8)', async () => {
    const { alert, result } = setup({ permissions: { adjustSubmit: true } });
    await act(async () => {
      await result.current.handleStatusChange(item('a', 'Lan', 'nv.lan'), 'approved');
      await result.current.handleBulkStatusChange('approved');
    });
    expect(alert).toHaveBeenCalledWith('Bạn không có quyền duyệt điểm KPI bổ sung.');
    expect(storeMocks.updateKpiAdjustmentStatus).not.toHaveBeenCalled();
  });

  it('xóa thành công: phiếu chỉ biến mất sau khi máy chủ xác nhận', async () => {
    let resolveCall;
    storeMocks.removeKpiAdjustment.mockImplementation(() => new Promise((resolve) => { resolveCall = resolve; }));
    const { confirm, result, setAdjustments } = setup();

    let pending;
    await act(async () => {
      pending = result.current.handleDelete(item('a', 'Lan', 'nv.lan'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(confirm).toHaveBeenCalledWith('Bạn có chắc chắn muốn xóa mục điểm KPI bổ sung này?', { variant: 'destructive', confirmLabel: 'Xóa' });
    expect(setAdjustments).not.toHaveBeenCalled();

    await act(async () => {
      resolveCall(true);
      await pending;
    });
    expect(storeMocks.removeKpiAdjustment).toHaveBeenCalledWith('a', { actor: 'tp.minh', permissions: { adjustApprove: true, adjustSubmit: true } });
    expect(setAdjustments).toHaveBeenCalledWith([{ id: 'fresh' }]);
  });

  it('xóa lỗi hoặc bấm Hủy: phiếu còn nguyên', async () => {
    storeMocks.removeKpiAdjustment.mockRejectedValue(new Error('Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt.'));
    const failing = setup();
    await act(async () => { await failing.result.current.handleDelete(item('a', 'Lan', 'nv.lan')); });
    expect(failing.alert).toHaveBeenCalledWith('Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt.');
    expect(failing.setAdjustments).not.toHaveBeenCalled();

    storeMocks.removeKpiAdjustment.mockClear();
    const cancelled = setup({ confirmResult: false });
    await act(async () => { await cancelled.result.current.handleDelete(item('a', 'Lan', 'nv.lan')); });
    expect(storeMocks.removeKpiAdjustment).not.toHaveBeenCalled();
  });
});
