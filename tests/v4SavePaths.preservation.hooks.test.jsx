/*
 * Property 2: Preservation - Thao tác bị chặn ở giao diện giữ nguyên thông báo và không gọi hàm ghi (mức hook).
 * **Validates: Requirements 3.8, 3.9, 3.11, 3.14**
 *
 * Giả hàm ghi của lib bằng vi.fn; không import cờ nhóm. Mọi câu thông báo lấy từ lần chạy trên mã chưa sửa (HEAD e3e5e05).
 */
import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearStorageCache, updateCachedItem } from '@/lib/storageClient.js';
import { IMPORT_COLUMN_IDS } from '@/lib/importColumnConfig.js';
import useDataImporterColumnConfig from '@/components/dataImporter/useDataImporterColumnConfig.jsx';
import { useKpiAdjustmentForm } from '@/components/kpi-adjustments/hooks/useKpiAdjustmentForm.js';
import useRulesEditorWorkflow from '@/components/rules-editor/hooks/useRulesEditorWorkflow.js';
import useMSTAssignmentRowCommitWorkspace from '@/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js';
import useMSTAssignmentImportSaveWorkspace from '@/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js';
import { createDefaultRuleSetV2 } from '../packages/domain/src/defaultRules.js';
import { flushAsync } from './helpers/v4SavePathsHarness.js';

const mocks = vi.hoisted(() => ({
  ...Object.fromEntries(
    ['saveKpiAdjustment', 'saveMSTRow', 'deleteRule', 'restoreRuleVersion', 'fetchRulesHistoryFromServer',
      'saveImportColumnConfig', 'getImportColumnConfig', 'subscribeImportColumnConfig', 'alert', 'confirm'].map((name) => [name, vi.fn()]),
  ),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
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

describe('PR-H Gán MST và Đại lý (mức hook)', () => {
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
    mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1',
    effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên',
  };
  const ORIGINAL_KEY = '0101234567__2026-01-01__';

  function renderRowCommit({ isReadOnly, row }) {
    const alertFn = vi.fn();
    const baseline = createRowState(BASE_ROW, { originalKey: ORIGINAL_KEY });
    const view = renderHook(() => {
      const [rows, setRows] = useState([row(baseline)]);
      const [originalRows, setOriginalRows] = useState([baseline]);
      const [, setRecentlyImportedKeys] = useState(new Set());
      return {
        rows,
        ...useMSTAssignmentRowCommitWorkspace({
          actor: 'admin', createRowState, isReadOnly, makeRowKey,
          normalizeStatusLabel: (value) => String(value || '').trim(),
          normalizeStr: (value) => String(value || '').trim(),
          originalRows, refreshHistory: vi.fn(), setOriginalRows, setRecentlyImportedKeys, setRows,
          tidyMST: (value) => String(value || '').replace(/\D/g, ''),
          alertFn,
        }),
      };
    });
    return { ...view, alertFn };
  }

  it('PR-H3 chỉ đọc hoặc dòng không đổi: báo chặn, không gọi saveMSTRow', async () => {
    const readOnly = renderRowCommit({ isReadOnly: true, row: (baseline) => ({ ...baseline, person_export: 'Lan' }) });
    const unchanged = renderRowCommit({ isReadOnly: false, row: (baseline) => ({ ...baseline }) });
    await act(async () => {
      await readOnly.result.current.commitRow(readOnly.result.current.rows[0]);
      await unchanged.result.current.commitRow(unchanged.result.current.rows[0]);
      await flushAsync();
    });

    expect(texts(readOnly.alertFn)).toEqual(['Bạn không có quyền cập nhật dòng này.']);
    expect(texts(unchanged.alertFn)).toEqual(['Không có thay đổi mới để lưu.']);
    expect(mocks.saveMSTRow).not.toHaveBeenCalled();
  });

  it('PR-H4 chỉ đọc: Lưu bảng bị chặn, không gọi persistRows', async () => {
    const persistRows = vi.fn();
    const alertFn = vi.fn();
    const { result } = renderHook(() => {
      const [rows, setRows] = useState([createRowState(BASE_ROW, { originalKey: ORIGINAL_KEY })]);
      return useMSTAssignmentImportSaveWorkspace({
        actor: 'nv.lan',
        applyFrom: '',
        helpers: { createRowState, makeRowKey, findCell: (row, key) => row?.[key], normalizeStatusLabel: (v) => v, toISO: (v) => v },
        isReadOnly: true,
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
    });

    expect(texts(alertFn)).toEqual(['Bạn không có quyền lưu bảng MST.']);
    expect(persistRows).not.toHaveBeenCalled();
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
    return view;
  }

  it('PR-H7 bấm Hủy ở hộp xác nhận xóa bộ hoặc khôi phục phiên bản: không gọi deleteRule, restoreRuleVersion', async () => {
    mocks.confirm.mockResolvedValue(false);
    const { result } = await renderRules([ruleSet('rule-v2', 'Rule v2'), ruleSet('rule-x', 'Rule X')]);
    await act(async () => {
      await result.current.handleDeleteRule();
      await result.current.handleRestoreEntry({ id: 'hist-1', snapshot: { ...ruleSet('rule-v2', 'Rule v2'), version: 3 } });
      await flushAsync();
    });

    expect(texts(mocks.confirm)).toEqual(['Bạn chắc chắn muốn xóa bộ quy tắc "Rule v2"?', 'Khôi phục phiên bản 3 của Rule v2?']);
    expect(mocks.deleteRule).not.toHaveBeenCalled();
    expect(mocks.restoreRuleVersion).not.toHaveBeenCalled();
    expect(texts(mocks.alert)).toEqual([]);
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
