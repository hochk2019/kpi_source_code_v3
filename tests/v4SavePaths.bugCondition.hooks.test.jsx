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
import { useState } from 'react';
import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, vi } from 'vitest';

import { clearStorageCache, getItem, updateCachedItem } from '@/lib/storageClient.js';
import useDataImporterColumnConfig from '@/components/dataImporter/useDataImporterColumnConfig.jsx';
import { useKpiAdjustmentForm } from '@/components/kpi-adjustments/hooks/useKpiAdjustmentForm.js';
import useRulesEditorWorkflow from '@/components/rules-editor/hooks/useRulesEditorWorkflow.js';
import useMSTAssignmentRowCommitWorkspace from '@/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js';
import useMSTAssignmentImportSaveWorkspace from '@/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js';
import { createDefaultRuleSetV2 } from '../packages/domain/src/defaultRules.js';
import { captureUnhandledRejections, flushAsync, preHandledReject } from './helpers/v4SavePathsHarness.js';
import { bugIt } from './helpers/v4SavePathsFixedGroups.js';

const mocks = vi.hoisted(() => ({
  ...Object.fromEntries(
    ['saveKpiAdjustment', 'saveMSTRow', 'upsertMSTRows', 'saveRules', 'setDefaultRule', 'addRuleSet', 'fetchRulesHistoryFromServer',
      'saveImportColumnConfig', 'getImportColumnConfig', 'subscribeImportColumnConfig', 'alert', 'confirm'].map((name) => [name, vi.fn()]),
  ),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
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
      await act(async () => {
        await result.current.handleSetDefaultButton();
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

describe('BC-C2 Gán MST và Đại lý (mức hook)', () => {
  const makeRowKey = (row) => `${row?.mst || ''}__${row?.effective_from || ''}__${row?.effective_to || ''}`;
  const createRowState = (row, meta = {}) => ({
    mst: String(row?.mst || '').replace(/\D/g, ''),
    company: String(row?.company || '').trim(),
    person_import: String(row?.person_import || '').trim(),
    person_export: String(row?.person_export || '').trim(),
    team: String(row?.team || '').trim(),
    effective_from: row?.effective_from || '',
    effective_to: row?.effective_to || '',
    status: String(row?.status || '').trim(),
    __originalKey: meta.originalKey ?? null,
    __isNew: Boolean(meta.isNew),
  });
  const BASE_ROW = {
    mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: '', team: 'Team 1',
    effective_from: '2026-01-01', effective_to: '', status: 'Chưa gán nhân viên',
  };
  const ORIGINAL_KEY = '0101234567__2026-01-01__';

  bugIt('C2')('BC-C2c Lưu một dòng: chờ kết quả, báo đã lưu khi máy chủ xác nhận', async () => {
    const baseline = createRowState(BASE_ROW, { originalKey: ORIGINAL_KEY });
    const changed = { ...baseline, person_export: 'Hạnh', status: 'Đã gán nhân viên' };
    mocks.saveMSTRow.mockImplementation(async (row) => ({ ok: true, row, key: ORIGINAL_KEY, previousKey: ORIGINAL_KEY }));
    const alertFn = vi.fn();
    const { result } = renderHook(() => {
      const [rows, setRows] = useState([changed]);
      const [originalRows, setOriginalRows] = useState([baseline]);
      const [, setRecentlyImportedKeys] = useState(new Set());
      return {
        rows,
        ...useMSTAssignmentRowCommitWorkspace({
          actor: 'admin',
          createRowState,
          isReadOnly: false,
          makeRowKey,
          normalizeStatusLabel: (value) => String(value || '').trim(),
          normalizeStr: (value) => String(value || '').trim(),
          originalRows,
          refreshHistory: vi.fn(),
          setOriginalRows,
          setRecentlyImportedKeys,
          setRows,
          tidyMST: (value) => String(value || '').replace(/\D/g, ''),
          alertFn,
        }),
      };
    });
    await act(async () => {
      await result.current.commitRow(result.current.rows[0]);
      await flushAsync();
    });

    expect(mocks.saveMSTRow).toHaveBeenCalledTimes(1);
    expect(texts(alertFn), JSON.stringify(texts(alertFn))).toContain('Đã lưu thay đổi cho dòng này.');
  });

  bugIt('C2')('BC-C2d Lưu bảng lỗi: không báo "Lưu thành công!", báo "Lưu thất bại" kèm lý do', async () => {
    const message = 'Bạn không có quyền cập nhật gán MST.';
    const persistRows = vi.fn(() => preHandledReject(new Error(message)));
    const alertFn = vi.fn();
    const { result } = renderHook(() => {
      const [rows, setRows] = useState([createRowState(BASE_ROW, { originalKey: ORIGINAL_KEY })]);
      return useMSTAssignmentImportSaveWorkspace({
        actor: 'admin',
        applyFrom: '',
        helpers: { createRowState, makeRowKey, findCell: (row, key) => row?.[key], normalizeStatusLabel: (v) => v, toISO: (v) => v },
        isReadOnly: false,
        refreshHistory: vi.fn(),
        rows,
        setOriginalRows: vi.fn(),
        setRecentlyImportedKeys: vi.fn(),
        setRows,
        goToFirstPage: vi.fn(),
        alertFn,
        confirmFn: vi.fn(async () => true),
        loadRows: () => [],
        persistRows,
      });
    });
    await act(async () => {
      await result.current.onSave();
      await flushAsync();
    });

    const alerts = texts(alertFn);
    expect(persistRows).toHaveBeenCalledTimes(1);
    expect(alerts).not.toContain('Lưu thành công!');
    expect(alerts.some((text) => text.startsWith('Lưu thất bại') && text.includes(message))).toBe(true);
  });
});
