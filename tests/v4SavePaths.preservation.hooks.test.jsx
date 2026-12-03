/*
 * Property 2: Preservation - Thao tác bị chặn ở giao diện giữ nguyên thông báo và không gọi hàm ghi (mức hook).
 * **Validates: Requirements 3.8, 3.9, 3.11, 3.14**
 *
 * Giả hàm ghi của lib bằng vi.fn; không import cờ nhóm. Mọi câu thông báo lấy từ lần chạy trên mã chưa sửa (HEAD e3e5e05).
 */
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearStorageCache, updateCachedItem } from '@/lib/storageClient.js';
import { IMPORT_COLUMN_IDS } from '@/lib/importColumnConfig.js';
import useDataImporterColumnConfig from '@/components/dataImporter/useDataImporterColumnConfig.jsx';
import { useKpiAdjustmentForm } from '@/components/kpi-adjustments/hooks/useKpiAdjustmentForm.js';
import useRulesEditorWorkflow from '@/components/rules-editor/hooks/useRulesEditorWorkflow.js';
import MstPeriodsTab from '@/components/mst-periods/MstPeriodsTab.jsx';
import { createDefaultRuleSetV2 } from '../packages/domain/src/defaultRules.js';
import { flushAsync } from './helpers/v4SavePathsHarness.js';
import { createMstAssignmentsFakeServer } from './helpers/mstAssignmentsFakeServer.js';

const mocks = vi.hoisted(() => ({
  ...Object.fromEntries(
    ['saveKpiAdjustment', 'saveMSTRow', 'deleteRule', 'restoreRuleVersion', 'fetchRulesHistoryFromServer',
      'saveImportColumnConfig', 'getImportColumnConfig', 'subscribeImportColumnConfig', 'alert', 'confirm'].map((name) => [name, vi.fn()]),
  ),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
  mstPeriodsApi: {
    getOverview: vi.fn(),
    getDetail: vi.fn(),
    previewReapply: vi.fn(),
    applyReapply: vi.fn(),
  },
}));

vi.mock('@/components/mst-periods/mstPeriodsApi.js', () => ({
  createMstPeriodsApi: () => mocks.mstPeriodsApi,
}));

vi.mock('@/lib/store.js', async () => {
  const actual = await vi.importActual('@/lib/store.js');
  return { ...actual, saveKpiAdjustment: mocks.saveKpiAdjustment, saveMSTRow: mocks.saveMSTRow };
});

vi.mock('@/lib/rules.js', async () => {
  const actual = await vi.importActual('@/lib/rules.js');
  return {
    ...actual,
    deleteRule: mocks.deleteRule,
    restoreRuleVersion: mocks.restoreRuleVersion,
    fetchRulesHistoryFromServer: mocks.fetchRulesHistoryFromServer,
  };
});

vi.mock('@/lib/importColumnConfig.js', async () => {
  const actual = await vi.importActual('@/lib/importColumnConfig.js');
  return {
    ...actual,
    getImportColumnConfig: mocks.getImportColumnConfig,
    saveImportColumnConfig: mocks.saveImportColumnConfig,
    subscribeImportColumnConfig: mocks.subscribeImportColumnConfig,
  };
});

vi.mock('@/shared/toast.js', () => ({ toast: mocks.toast }));

vi.mock('@/hooks/useAppDialog.tsx', () => ({
  useAppDialog: () => ({ alert: mocks.alert, confirm: mocks.confirm }),
  AppDialogProvider: ({ children }) => children,
}));

const texts = (fn) => fn.mock.calls.map((call) => String(call[0]));

beforeEach(() => {
  clearStorageCache();
  for (const fn of [mocks.saveKpiAdjustment, mocks.saveMSTRow, mocks.deleteRule, mocks.restoreRuleVersion, mocks.saveImportColumnConfig]) {
    fn.mockReset();
  }
  mocks.getImportColumnConfig.mockReset().mockReturnValue({ hidden: ['history', 'update', 'status'], version: 2, widths: {} });
  mocks.subscribeImportColumnConfig.mockReset().mockReturnValue(() => {});
  mocks.fetchRulesHistoryFromServer.mockReset().mockResolvedValue([]);
  mocks.alert.mockReset().mockResolvedValue(undefined);
  mocks.confirm.mockReset().mockResolvedValue(true);
  Object.values(mocks.toast).forEach((fn) => fn.mockReset());
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  clearStorageCache();
});

describe('PR-H Điểm KPI +/- (mức hook)', () => {
  const renderForm = ({ canSubmit, permissions }) =>
    renderHook(() =>
      useKpiAdjustmentForm({
        currentUser: { username: 'nv.lan', permissions },
        settings: {},
        setSettings: vi.fn(),
        filterMonth: '2026-11',
        staffDefaults: {},
        canApprove: false,
        canSubmit,
        parseReferences: () => [],
        setAdjustments: vi.fn(),
      }),
    );

  it('PR-H1 thiếu tên nhân viên: báo lỗi, không gọi saveKpiAdjustment', async () => {
    const { result } = renderForm({ canSubmit: true, permissions: { adjustSubmit: true } });
    await act(async () => {
      await result.current.handleSubmit({ preventDefault() {} });
    });

    expect(result.current.formError).toBe('Vui lòng nhập tên nhân viên.');
    expect(mocks.saveKpiAdjustment).not.toHaveBeenCalled();
  });

  it('PR-H2 tài khoản không có quyền tạo: báo lỗi, không gọi saveKpiAdjustment', async () => {
    const { result } = renderForm({ canSubmit: false, permissions: {} });
    act(() => result.current.setForm((prev) => ({ ...prev, staffName: 'Lan', month: '2026-11' })));
    await act(async () => {
      await result.current.handleSubmit({ preventDefault() {} });
    });

    expect(result.current.formError).toBe('Tài khoản hiện không có quyền tạo điểm KPI bổ sung.');
    expect(result.current.form.staffName).toBe('Lan');
    expect(mocks.saveKpiAdjustment).not.toHaveBeenCalled();
  });
});

describe('PR-H Gán MST và Đại lý (mức màn hình MstPeriodsTab)', () => {
  const BASE_ROW = {
    mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1',
    effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên',
  };
  const OVERVIEW_ITEM = {
    mst: BASE_ROW.mst,
    company: BASE_ROW.company,
    state: 'assigned',
    missing: null,
    current: {
      effective_from: BASE_ROW.effective_from,
      effective_to: BASE_ROW.effective_to,
      person_import: BASE_ROW.person_import,
      person_export: BASE_ROW.person_export,
      team: BASE_ROW.team,
    },
    latest: {
      effective_from: BASE_ROW.effective_from,
      effective_to: BASE_ROW.effective_to,
      person_import: BASE_ROW.person_import,
      person_export: BASE_ROW.person_export,
      team: BASE_ROW.team,
    },
    periodCount: 1,
    origin: 'manual',
    lastChangedAt: null,
    lastChangedBy: null,
    agency: null,
    declarations: { total: 0, unassigned: 0, firstDate: null, lastDate: null },
  };
  const DETAIL = {
    mst: BASE_ROW.mst,
    company: BASE_ROW.company,
    state: 'assigned',
    missing: null,
    periods: [{
      ...BASE_ROW,
      origin: 'manual',
      declarations: { total: 0, unassigned: 0, mismatch: 0 },
    }],
    gaps: [],
    agency: null,
    suggested: { agency: null, company: BASE_ROW.company },
    history: [],
  };
  const OVERVIEW = {
    items: [OVERVIEW_ITEM],
    counts: { total: 1, assigned: 1, partial: 0, pending: 0, expired: 0, conflict: 0 },
    unassignedDeclarations: 0,
    unknownTaxCodes: 0,
    today: '2026-11-28',
  };
  const NO_REAPPLY_PREVIEW = {
    total: 0,
    willChange: 0,
    unchanged: 0,
    skippedNoAssignee: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    samples: [],
  };

  const mstServer = createMstAssignmentsFakeServer();
  let fetchSpy = null;

  const renderMstTab = (props = {}) => render(<MstPeriodsTab currentUser={{ username: 'admin' }} canEdit {...props} />);
  const waitForRow = async () => {
    await waitFor(() => expect(screen.getByRole('row', { name: new RegExp(BASE_ROW.mst) })).toBeTruthy());
  };
  const openEditDialog = async (user) => {
    await waitForRow();
    await user.click(screen.getByRole('row', { name: new RegExp(BASE_ROW.mst) }));
    const panel = await screen.findByRole('dialog', { name: new RegExp(BASE_ROW.mst) });
    await within(panel).findByText('01/01/2026 → nay');
    await user.click(within(panel).getByRole('button', { name: 'Sửa giai đoạn' }));
    return screen.findByRole('dialog', { name: 'Sửa giai đoạn' });
  };

  beforeEach(() => {
    window.history.replaceState({}, '', '/?tab=mst-hq');
    mstServer.reset([BASE_ROW]);
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) =>
      mstServer.respond(url, init) ?? { ok: true, status: 200, json: async () => ({ ok: true }) },
    );
    mocks.mstPeriodsApi.getOverview.mockReset().mockResolvedValue(structuredClone(OVERVIEW));
    mocks.mstPeriodsApi.getDetail.mockReset().mockImplementation(async () => structuredClone(DETAIL));
    mocks.mstPeriodsApi.previewReapply.mockReset().mockResolvedValue(structuredClone(NO_REAPPLY_PREVIEW));
    mocks.mstPeriodsApi.applyReapply.mockReset().mockResolvedValue({ changed: 0 });
  });

  afterEach(() => {
    cleanup();
    fetchSpy?.mockRestore();
    fetchSpy = null;
  });

  it('PR-H3 form sửa giai đoạn không đổi: đóng form mà không gửi request ghi', async () => {
    const user = userEvent.setup();
    renderMstTab();
    const dialog = await openEditDialog(user);

    await user.click(within(dialog).getByRole('button', { name: 'Lưu giai đoạn' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sửa giai đoạn' })).toBeNull());
    expect(mstServer.state.calls).toHaveLength(0);
    expect(mocks.toast.success).not.toHaveBeenCalled();
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  it('PR-H4 người chỉ đọc: không có điều khiển ghi và không gửi request ghi', async () => {
    const user = userEvent.setup();
    renderMstTab({ canEdit: false });
    await waitForRow();

    expect(screen.queryByRole('button', { name: 'Thêm MST' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gán cho MST' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chuyển giao' })).toBeNull();

    await user.click(screen.getByRole('row', { name: new RegExp(BASE_ROW.mst) }));
    const panel = await screen.findByRole('dialog', { name: new RegExp(BASE_ROW.mst) });
    await within(panel).findByText('01/01/2026 → nay');
    expect(within(panel).queryByRole('button', { name: 'Sửa giai đoạn' })).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Kết thúc giai đoạn' })).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Xóa giai đoạn' })).toBeNull();
    await flushAsync();
    expect(mstServer.state.calls).toHaveLength(0);
  });
});

describe('PR-H cấu hình cột tab Danh sách (mức hook)', () => {
  const renderColumnConfig = (props) => renderHook(() => useDataImporterColumnConfig(props));
  const KEEP_ONE = 'Cần giữ lại ít nhất một cột dữ liệu hiển thị.';

  it('PR-H5 ẩn hết cột dữ liệu hoặc người không phải admin đổi cột nhạy cảm: bị chặn, không lưu', async () => {
    const admin = renderColumnConfig({ actor: 'admin', isAdminRole: true });
    act(() => admin.result.current.setColumnConfigOpen(true));
    act(() => admin.result.current.setColumnDraftHidden(new Set(IMPORT_COLUMN_IDS)));
    await act(async () => {
      await admin.result.current.handleApplyColumnConfig();
    });
    expect(admin.result.current.columnDraftError).toBe(KEEP_ONE);
    expect(admin.result.current.columnConfigOpen).toBe(true);

    // Bật ẩn lần lượt: cột dữ liệu cuối cùng còn hiện không được ẩn.
    const toggler = renderColumnConfig({ actor: 'admin', isAdminRole: true });
    act(() => toggler.result.current.setColumnConfigOpen(true));
    for (const id of IMPORT_COLUMN_IDS.filter((key) => key !== 'status')) {
      act(() => toggler.result.current.handleToggleColumnDraft(id));
    }
    expect(toggler.result.current.columnDraftError).toBe(KEEP_ONE);
    expect(IMPORT_COLUMN_IDS.every((key) => toggler.result.current.columnDraftHidden.has(key))).toBe(false);

    const staff = renderColumnConfig({ actor: 'nv.lan', isAdminRole: false });
    act(() => staff.result.current.setColumnConfigOpen(true));
    act(() => staff.result.current.handleToggleColumnDraft('status'));
    await act(async () => {
      await staff.result.current.handleApplyColumnConfig();
    });
    expect(texts(mocks.toast.info)).toEqual(['Chỉ tài khoản admin mới được thay đổi hiển thị của mục này.']);
    expect(staff.result.current.columnDraftHidden.has('status')).toBe(true);
    expect(mocks.saveImportColumnConfig).not.toHaveBeenCalled();
  });

  it('PR-H6 khôi phục mặc định gửi đúng cấu hình mặc định', async () => {
    mocks.saveImportColumnConfig.mockImplementation(async (config) => config);
    const { result } = renderColumnConfig({ actor: 'admin', isAdminRole: true });
    await act(async () => {
      await result.current.handleResetColumnConfig();
      await flushAsync();
    });

    expect(mocks.saveImportColumnConfig).toHaveBeenCalledTimes(1);
    expect(mocks.saveImportColumnConfig.mock.calls[0][0]).toEqual({ hidden: ['history', 'update', 'status'], widths: {} });
    expect(mocks.saveImportColumnConfig.mock.calls[0][1]).toMatchObject({ actor: 'admin' });
  });
});

describe('PR-H Quy tắc KPI (mức hook)', () => {
  const ruleSet = (id, name) => ({ ...createDefaultRuleSetV2(), id, name, version: 1, updatedAt: '2026-11-01T00:00:00.000Z' });
  async function renderRules(sets) {
    updateCachedItem('kpi_rules_v2', JSON.stringify({ version: 2, activeId: 'rule-v2', sets }));
    const view = renderHook(() => useRulesEditorWorkflow({ canEdit: true, currentUser: { username: 'admin' } }));
    await act(async () => {
      await flushAsync();
    });
    await act(async () => { view.result.current.enterEditMode(); });
    return view;
  }

  it('PR-H7 bộ đang áp dụng: xóa bị chặn ngay từ đầu; khôi phục mở hộp thoại ngày — chưa xác nhận thì không gọi mutation', async () => {
    const { result } = await renderRules([ruleSet('rule-v2', 'Rule v2'), ruleSet('rule-x', 'Rule X')]);
    await act(async () => {
      await result.current.handleDeleteRule();
      await result.current.handleRestoreEntry({ id: 'hist-1', snapshot: { ...ruleSet('rule-v2', 'Rule v2'), version: 3 } });
      await flushAsync();
    });

    // doi co chu dich (C3 design 6.3): xoa bo dang ap dung bi chan tham lang — khong hoi xac nhan, khong mutation.
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(mocks.deleteRule).not.toHaveBeenCalled();
    // khoi phuc phien ban cua bo dang ap dung mo hop thoai "Ap dung tu ngay" thay cho xac nhan chung.
    expect(result.current.effectiveDateDialog.open).toBe(true);
    expect(mocks.restoreRuleVersion).not.toHaveBeenCalled();
    expect(texts(mocks.alert)).toEqual([]);
  });

  it('PR-H7 bộ không áp dụng: bấm Hủy ở hộp xác nhận xóa thì không gọi deleteRule', async () => {
    mocks.confirm.mockResolvedValue(false);
    const { result } = await renderRules([ruleSet('rule-v2', 'Rule v2'), ruleSet('rule-x', 'Rule X')]);
    await act(async () => {
      await result.current.handleSelectTab('rule-x');
      await flushAsync();
    });
    await act(async () => {
      await result.current.handleDeleteRule();
      await flushAsync();
    });

    expect(texts(mocks.confirm)).toEqual(['Bạn chắc chắn muốn xóa bộ quy tắc "Rule X"?']);
    expect(mocks.deleteRule).not.toHaveBeenCalled();
  });

  it('PR-H7 chỉ còn một bộ quy tắc: báo không xóa được, không hỏi xác nhận, không gọi deleteRule (3.9)', async () => {
    const { result } = await renderRules([ruleSet('rule-v2', 'Rule v2')]);
    await act(async () => {
      await result.current.handleDeleteRule();
    });

    expect(texts(mocks.alert)).toEqual(['Không thể xóa bộ quy tắc cuối cùng.']);
    expect(mocks.confirm).not.toHaveBeenCalled();
    expect(mocks.deleteRule).not.toHaveBeenCalled();
  });
});
