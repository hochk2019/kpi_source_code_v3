/*
 * Property 1: Bug Condition - Giao diện chỉ báo thành công khi máy chủ xác nhận (mức hook).
 * **Validates: Requirements 1.1, 1.7, 1.8, 1.11, 1.13, 1.14, 1.21, 1.22, 1.24**
 *
 * Giả hàm ghi của lib bằng vi.fn; hàm ghi lỗi trả preHandledReject(...) để mã chưa sửa không sinh unhandled rejection.
 * Ca của nhóm chưa sửa chạy dạng `it.fails` theo cờ ở tests/helpers/v4SavePathsFixedGroups.js.
 *
 * // Phản ví dụ trên mã chưa sửa (HEAD e3e5e05):
 * - BC-D2: toast.success("Đã cập nhật cấu hình cột Import Data.") vẫn hiện dù lưu lỗi (hàm lưu không được chờ).
 * - BC-D3: toast.success("Đã khôi phục cấu hình cột Import Data mặc định.") vẫn hiện dù lưu lỗi.
 * - BC-D4: thả chuột sau khi kéo độ rộng, lưu lỗi: toast.error không được gọi lần nào.
 * - BC-A4: lưu phiếu lỗi: formError = "" và biểu mẫu bị xóa (staffName rỗng).
 * - BC-B6: lưu bộ quy tắc lỗi: alert "Đã lưu bộ quy tắc Rule v2." vẫn hiện.
 * - BC-B7: thêm bộ quy tắc: activeTab = "rule-v2", không chuyển sang "rule-new" (1.11).
 * - BC-B8: đặt mặc định lỗi: alert "Đã đặt "Rule X" làm bộ quy tắc mặc định." vẫn hiện (1.8).
 * - BC-C2c: lưu một dòng thành công: alert ["Không thể lưu dòng này. Vui lòng thử lại sau."] (1.14).
 * - BC-C2d: lưu bảng lỗi: alert ["Lưu thành công!"] (1.13).
 */
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';

import { clearStorageCache, getItem, updateCachedItem } from '@/lib/storageClient.js';
import useDataImporterColumnConfig from '@/components/dataImporter/useDataImporterColumnConfig.jsx';
import { useKpiAdjustmentForm } from '@/components/kpi-adjustments/hooks/useKpiAdjustmentForm.js';
import useRulesEditorWorkflow from '@/components/rules-editor/hooks/useRulesEditorWorkflow.js';
import MstPeriodsTab from '@/components/mst-periods/MstPeriodsTab.jsx';
import { createDefaultRuleSetV2 } from '../packages/domain/src/defaultRules.js';
import { captureUnhandledRejections, flushAsync, preHandledReject } from './helpers/v4SavePathsHarness.js';
import { bugIt } from './helpers/v4SavePathsFixedGroups.js';
import { createMstAssignmentsFakeServer } from './helpers/mstAssignmentsFakeServer.js';

const mocks = vi.hoisted(() => ({
  ...Object.fromEntries(
    ['saveKpiAdjustment', 'saveMSTRow', 'upsertMSTRows', 'saveRules', 'setDefaultRule', 'addRuleSet', 'fetchRulesHistoryFromServer',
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
  return { ...actual, saveKpiAdjustment: mocks.saveKpiAdjustment, saveMSTRow: mocks.saveMSTRow, upsertMSTRows: mocks.upsertMSTRows };
});

vi.mock('@/lib/rules.js', async () => {
  const actual = await vi.importActual('@/lib/rules.js');
  return {
    ...actual,
    saveRules: mocks.saveRules,
    setDefaultRule: mocks.setDefaultRule,
    addRuleSet: mocks.addRuleSet,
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

const MSG_500 = 'Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.';
const MSG_RULE_409 = 'Bộ quy tắc "Rule v2" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.';

const ruleSet = (id, name) => ({ ...createDefaultRuleSetV2(), id, name, version: 1, updatedAt: '2026-11-01T00:00:00.000Z' });
const SEED_RULES = { version: 2, activeId: 'rule-v2', sets: [ruleSet('rule-v2', 'Rule v2'), ruleSet('rule-x', 'Rule X')] };

let unhandled = null;

beforeEach(() => {
  clearStorageCache();
  for (const fn of [mocks.saveKpiAdjustment, mocks.saveMSTRow, mocks.upsertMSTRows, mocks.saveRules, mocks.setDefaultRule, mocks.addRuleSet]) {
    fn.mockReset();
  }
  mocks.saveImportColumnConfig.mockReset();
  mocks.getImportColumnConfig.mockReset().mockReturnValue({ hidden: ['history', 'update', 'status'], version: 2, widths: {} });
  mocks.subscribeImportColumnConfig.mockReset().mockReturnValue(() => {});
  mocks.fetchRulesHistoryFromServer.mockReset().mockResolvedValue([]);
  mocks.alert.mockReset().mockResolvedValue(undefined);
  mocks.confirm.mockReset().mockResolvedValue(true);
  Object.values(mocks.toast).forEach((fn) => fn.mockReset());
  unhandled = captureUnhandledRejections();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  unhandled?.restore();
  unhandled = null;
  vi.restoreAllMocks();
  clearStorageCache();
});

const texts = (fn) => fn.mock.calls.map((call) => String(call[0]));

describe('BC-D cấu hình cột tab Danh sách (mức hook)', () => {
  const renderColumnConfig = () => renderHook(() => useDataImporterColumnConfig({ actor: 'admin', isAdminRole: true }));

  bugIt('D')('BC-D2 Áp dụng cấu hình cột lỗi: không báo thành công, giữ hộp thoại, hiện câu lỗi', async () => {
    mocks.saveImportColumnConfig.mockImplementation(() => preHandledReject(new Error(MSG_500)));
    const { result } = renderColumnConfig();
    act(() => result.current.setColumnConfigOpen(true));
    act(() => result.current.handleToggleColumnDraft('agency'));
    await act(async () => {
      await result.current.handleApplyColumnConfig();
      await flushAsync();
    });

    expect(mocks.saveImportColumnConfig).toHaveBeenCalledTimes(1);
    expect(texts(mocks.toast.success)).not.toContain('Đã cập nhật cấu hình cột Import Data.');
    expect(result.current.columnDraftError).toBe(MSG_500);
    expect(result.current.columnConfigOpen).toBe(true);
  });

  bugIt('D')('BC-D3 Khôi phục mặc định lỗi: không báo thành công, có toast lỗi', async () => {
    mocks.saveImportColumnConfig.mockImplementation(() => preHandledReject(new Error(MSG_500)));
    const { result } = renderColumnConfig();
    await act(async () => {
      await result.current.handleResetColumnConfig();
      await flushAsync();
    });

    expect(texts(mocks.toast.success)).not.toContain('Đã khôi phục cấu hình cột Import Data mặc định.');
    expect(mocks.toast.error).toHaveBeenCalledWith(
      'Không thể khôi phục cấu hình cột. Vui lòng thử lại.',
      expect.objectContaining({ prefix: false }),
    );
  });

  bugIt('D')('BC-D4 Lưu độ rộng cột lỗi: có toast lỗi', async () => {
    mocks.saveImportColumnConfig.mockImplementation(() => preHandledReject(new Error(MSG_500)));
    const { result } = renderColumnConfig();
    act(() => result.current.registerHeaderRef('date', { getBoundingClientRect: () => ({ width: 160 }) }));
    const handle = result.current.renderResizeHandle('date');
    act(() => handle.props.onMouseDown({ clientX: 100, preventDefault() {}, stopPropagation() {} }));
    await act(async () => {
      fireEvent.mouseMove(window, { clientX: 150 });
      fireEvent.mouseUp(window, { clientX: 150 });
      await flushAsync();
    });

    expect(mocks.saveImportColumnConfig).toHaveBeenCalledTimes(1);
    expect(mocks.toast.error).toHaveBeenCalledWith(
      'Không thể lưu chiều rộng cột. Vui lòng thử lại.',
      expect.objectContaining({ prefix: false }),
    );
  });
});

describe('BC-A Điểm KPI +/- (mức hook)', () => {
  bugIt('A')('BC-A4 Lưu phiếu lỗi: hiện câu lỗi, giữ nội dung biểu mẫu', async () => {
    const message = 'Bạn không có quyền thao tác điểm KPI bổ sung.';
    mocks.saveKpiAdjustment.mockImplementation(() => preHandledReject(new Error(message)));
    const { result } = renderHook(() =>
      useKpiAdjustmentForm({
        currentUser: { username: 'nv.lan', permissions: { adjustSubmit: true } },
        settings: {},
        setSettings: vi.fn(),
        filterMonth: '2026-11',
        staffDefaults: {},
        canApprove: false,
        canSubmit: true,
        parseReferences: () => [],
        setAdjustments: vi.fn(),
      }),
    );
    act(() => result.current.setForm((prev) => ({ ...prev, staffName: 'Lan', month: '2026-11' })));
    await act(async () => {
      await result.current.handleSubmit({ preventDefault() {} });
      await flushAsync();
    });

    expect(mocks.saveKpiAdjustment).toHaveBeenCalledTimes(1);
    expect(result.current.formError).toBe(message);
    expect(result.current.form.staffName).toBe('Lan');
  });
});

describe('BC-B Quy tắc KPI (mức hook)', () => {
  async function renderRules() {
    updateCachedItem('kpi_rules_v2', JSON.stringify(SEED_RULES));
    const view = renderHook(() => useRulesEditorWorkflow({ canEdit: true, currentUser: { username: 'admin' } }));
    await act(async () => {
      await flushAsync();
    });
    await act(async () => { view.result.current.enterEditMode(); });
    return view;
  }

  bugIt('B')('BC-B6 Lưu bộ quy tắc lỗi: không báo đã lưu, hiện câu lỗi, giữ bản nháp', async () => {
    mocks.saveRules.mockImplementation(() => preHandledReject(new Error(MSG_RULE_409)));
    const { result } = await renderRules();
    act(() => result.current.updateRule((prev) => ({ ...prev, applyFrom: '2099-12-31' })));
    await act(async () => {
      await result.current.handleSave();
      await flushAsync();
    });

    const alerts = texts(mocks.alert);
    expect(alerts.filter((text) => text.includes('Đã lưu bộ quy tắc'))).toEqual([]);
    expect(alerts.some((text) => text.includes(MSG_RULE_409))).toBe(true);
    expect(result.current.dirty).toBe(true);
  });

  bugIt('B')('BC-B7 Thêm bộ quy tắc: chờ máy chủ tạo xong rồi chuyển sang tab bộ mới', async () => {
    mocks.addRuleSet.mockImplementation(async (template) => {
      const saved = { ...template, id: 'rule-new' };
      const current = JSON.parse(getItem('kpi_rules_v2'));
      updateCachedItem('kpi_rules_v2', JSON.stringify({ ...current, sets: [...current.sets, saved] }));
      return saved;
    });
    mocks.saveRules.mockImplementation(async (rule) => rule);
    const { result } = await renderRules();
    await act(async () => {
      await result.current.handleAddRule();
      await flushAsync();
    });

    expect(result.current.activeTab).toBe('rule-new');
  });

  bugIt('B')('BC-B8 Đặt mặc định lỗi: không báo thành công, hiện câu lỗi', async () => {
    mocks.setDefaultRule.mockImplementation(() => preHandledReject(new Error(MSG_500)));
    const { result } = await renderRules();
    await act(async () => {
      await result.current.handleSelectTab('rule-x');
    });
    let renderError = null;
    try {
      // doi co chu dinh (C3 design 6.3): dat mac dinh mo hop thoai tac dong co ngay truoc —
      // phai xac nhan qua dialog thi lenh dat mac dinh (va loi may chu) moi xay ra.
      // Tach tung act() de state hoi thoai flush giua cac buoc.
      await act(async () => {
        await result.current.requestSetDefault();
      });
      expect(result.current.impactDialog.open).toBe(true);
      await act(async () => {
        await result.current.confirmImpactDialog();
        await flushAsync();
      });
    } catch (error) {
      renderError = error;
    }

    const alerts = texts(mocks.alert);
    expect(alerts.filter((text) => text.includes('làm bộ quy tắc mặc định.'))).toEqual([]);
    expect(alerts.some((text) => text.includes(MSG_500))).toBe(true);
    expect(renderError).toBeNull();
  });
});

describe('BC-C2 Gán MST và Đại lý (mức màn hình MstPeriodsTab)', () => {
  const BASE_ROW = {
    mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: '', team: 'Team 1',
    effective_from: '2026-01-01', effective_to: '', status: 'Chưa gán nhân viên',
  };
  const OVERVIEW_ITEM = {
    mst: BASE_ROW.mst,
    company: BASE_ROW.company,
    state: 'partial',
    missing: 'export',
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
  const OVERVIEW = {
    items: [OVERVIEW_ITEM],
    counts: { total: 1, assigned: 0, partial: 1, pending: 0, expired: 0, conflict: 0 },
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

  const readMstCache = () => JSON.parse(getItem('mst_rows_v2') || '[]');
  const renderMstTab = (props = {}) => render(<MstPeriodsTab currentUser={{ username: 'admin' }} canEdit {...props} />);
  const chooseStaff = async (user, dialog, label, name) => {
    await user.click(within(dialog).getByRole('combobox', { name: label }));
    await user.click(await screen.findByRole('option', { name: new RegExp(name) }));
  };
  const fillNewMstForm = async (user, dialog) => {
    await user.type(within(dialog).getByLabelText('MST'), '0109999999');
    await user.type(within(dialog).getByLabelText('Tên công ty'), 'Công ty Mới');
    await chooseStaff(user, dialog, 'Phụ trách nhập', 'Phương');
    await chooseStaff(user, dialog, 'Phụ trách xuất', 'Hạnh');
    await user.click(within(dialog).getByRole('radio', { name: 'Chọn ngày' }));
    fireEvent.change(within(dialog).getByLabelText('Ngày áp dụng'), { target: { value: '2026-07-01' } });
  };

  beforeEach(() => {
    window.history.replaceState({}, '', '/?tab=mst-hq');
    mstServer.reset([BASE_ROW]);
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) =>
      mstServer.respond(url, init) ?? { ok: true, status: 200, json: async () => ({ ok: true }) },
    );
    mocks.mstPeriodsApi.getOverview.mockReset().mockResolvedValue(structuredClone(OVERVIEW));
    mocks.mstPeriodsApi.getDetail.mockReset().mockRejectedValue(new Error('Không có chi tiết trong test này'));
    mocks.mstPeriodsApi.previewReapply.mockReset().mockResolvedValue(structuredClone(NO_REAPPLY_PREVIEW));
    mocks.mstPeriodsApi.applyReapply.mockReset().mockResolvedValue({ changed: 0 });
  });

  afterEach(() => {
    cleanup();
    fetchSpy?.mockRestore();
    fetchSpy = null;
  });

  bugIt('C2')('BC-C2c Lưu MST qua dialog mới: chờ 2xx rồi cache mới đổi và báo đã thêm', async () => {
    const user = userEvent.setup();
    renderMstTab();
    await screen.findByRole('button', { name: 'Thêm MST' });
    await waitFor(() => expect(readMstCache()).toEqual(mstServer.state.rows));

    await user.click(screen.getByRole('button', { name: 'Thêm MST' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm MST' });
    await fillNewMstForm(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Thêm MST' }));

    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Đã thêm MST 0109999999', { prefix: false }));
    expect(mstServer.state.calls).toHaveLength(1);
    expect(mstServer.state.calls[0]).toMatchObject({ method: 'POST', path: '/api/v4/mst-assignments/batch' });
    expect(readMstCache()).toEqual(mstServer.state.rows);
    expect(readMstCache()).toEqual(expect.arrayContaining([
      expect.objectContaining({
        mst: '0109999999',
        company: 'Công ty Mới',
        person_import: 'Phương',
        person_export: 'Hạnh',
        team: 'Team 1',
        effective_from: '2026-07-01',
      }),
    ]));
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });

  bugIt('C2')('BC-C2d Lưu MST lỗi: cache giữ nguyên, giữ giá trị đã nhập và hiện lỗi tiếng Việt', async () => {
    const user = userEvent.setup();
    renderMstTab();
    await screen.findByRole('button', { name: 'Thêm MST' });
    await waitFor(() => expect(readMstCache()).toEqual(mstServer.state.rows));
    const before = readMstCache();
    mstServer.state.failWith = { status: 500, code: 'internal_error', message: 'boom' };

    await user.click(screen.getByRole('button', { name: 'Thêm MST' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm MST' });
    await fillNewMstForm(user, dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Thêm MST' }));

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith(MSG_500, { prefix: false }));
    expect(mstServer.state.calls).toHaveLength(1);
    expect(readMstCache()).toEqual(before);
    expect(screen.getByRole('dialog', { name: 'Thêm MST' })).toBeTruthy();
    expect(within(dialog).getByLabelText('MST')).toHaveValue('0109999999');
    expect(within(dialog).getByLabelText('Tên công ty')).toHaveValue('Công ty Mới');
    expect(within(dialog).getByLabelText('Ngày áp dụng')).toHaveValue('2026-07-01');
    expect(mocks.toast.success).not.toHaveBeenCalled();
  });
});
