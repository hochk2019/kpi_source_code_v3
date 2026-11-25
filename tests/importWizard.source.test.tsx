import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExcelSourcePanel } from '@/components/importWorkspace/importWizard/ExcelSourcePanel';
import { ImportSourceStep } from '@/components/importWorkspace/importWizard/ImportSourceStep';
import { createInitialWizardState } from '@/components/importWorkspace/importWizard/importWizardMachine';
import type { ImportWorkspaceAccess } from '@/components/importWorkspace/importWorkspaceAccess';
import { ImportAnnouncerProvider } from '@/components/importWorkspace/ImportLiveRegion';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';

afterEach(cleanup);

const baseAccess: ImportWorkspaceAccess = {
  canViewList: true, canEditRows: false, canEditReviewedRows: false, canHardDelete: false,
  canUploadFile: false, canSyncEcus: false, canViewHistory: false, canViewAllHistory: false,
  canManageSources: false, canManageAlerts: false, canReviewRows: false, visibleTabs: ['list'],
};
const fileOnly = { ...baseAccess, canUploadFile: true };
const ecusOnly = { ...baseAccess, canSyncEcus: true };
const both = { ...baseAccess, canUploadFile: true, canSyncEcus: true };

const excelHandlers = () => ({ onFileChosen: vi.fn(), onClear: vi.fn(), onDownloadTemplate: vi.fn() });

function renderStep(access: ImportWorkspaceAccess, dispatch = vi.fn(), excel = excelHandlers()) {
  const state = createInitialWizardState(access, new Date(2026, 4, 10));
  render(
    <ImportAnnouncerProvider>
      <ImportSourceStep state={state} dispatch={dispatch} access={access} headingRef={null} excel={excel}
        ecusPanel={<div data-testid="ecus-panel" />} />
    </ImportAnnouncerProvider>,
  );
  return { dispatch, excel };
}

describe('ImportSourceStep', () => {
  it('chỉ có quyền file: không có radiogroup, hiện panel Excel, h2 focus được', () => {
    renderStep(fileOnly);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: IMPORT_COPY.source.title }).getAttribute('tabindex')).toBe('-1');
    expect(screen.getByLabelText(IMPORT_COPY.source.file.dropzone)).toBeTruthy();
  });

  it('chỉ có quyền ECUS: không có radiogroup, hiện panel ECUS', () => {
    renderStep(ecusOnly);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByTestId('ecus-panel')).toBeTruthy();
  });

  it('có cả hai quyền: 2 thẻ nguồn và đổi nguồn dispatch SELECT_SOURCE', async () => {
    const { dispatch } = renderStep(both);
    expect(screen.getByRole('radiogroup')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    await userEvent.click(screen.getByRole('radio', { name: new RegExp(IMPORT_COPY.source.ecus.label) }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'SELECT_SOURCE', source: 'ecus' });
  });
});

describe('ExcelSourcePanel', () => {
  const panel = (over: Partial<Parameters<typeof ExcelSourcePanel>[0]> = {}) => {
    const handlers = excelHandlers();
    render(
      <ImportAnnouncerProvider>
        <ExcelSourcePanel file={null} status="idle" error={null} {...handlers} {...over} />
      </ImportAnnouncerProvider>,
    );
    return handlers;
  };

  it('input file tìm được bằng label, accept .xlsx,.xlsm và upload gọi onFileChosen', async () => {
    const { onFileChosen } = panel();
    const input = screen.getByLabelText(IMPORT_COPY.source.file.dropzone) as HTMLInputElement;
    expect(input.getAttribute('accept')).toBe('.xlsx,.xlsm');
    const file = new File(['x'], 'a.xlsx');
    await userEvent.upload(input, file);
    expect(onFileChosen).toHaveBeenCalledWith(file);
  });

  it('chỉ có một nút "Chọn file"', () => {
    panel();
    expect(screen.getAllByRole('button', { name: IMPORT_COPY.source.file.choose })).toHaveLength(1);
  });

  it('thả nhiều file chỉ nhận file đầu', () => {
    const { onFileChosen } = panel();
    const a = new File(['x'], 'a.xlsx');
    const b = new File(['y'], 'b.xlsx');
    fireEvent.drop(screen.getByTestId('import-dropzone'), { dataTransfer: { files: [a, b] } });
    expect(onFileChosen).toHaveBeenCalledTimes(1);
    expect(onFileChosen).toHaveBeenCalledWith(a);
  });

  it('lỗi parse hiển thị ngay tại vùng chọn file; lỗi stage khác thì không', () => {
    const error = { stage: 'parse' as const, code: 'file_type', message: IMPORT_COPY.errors.fileType };
    panel({ error });
    expect(screen.getByRole('alert').textContent).toContain(IMPORT_COPY.errors.fileType);
    cleanup();
    panel({ error: { ...error, stage: 'preview' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('file đã đọc: thẻ thông tin, nút bỏ chọn và tải mẫu gọi callback', async () => {
    const handlers = panel({
      file: { fileName: 'tk.xlsx', fileSize: 2048, sheetName: 'S1', sheetRows: [], rows: [{}, {}] as never },
      status: 'sourceReady',
    });
    expect(screen.getByText(/tk\.xlsx/).textContent).toContain('Sheet "S1"');
    await userEvent.click(screen.getByRole('button', { name: IMPORT_COPY.source.file.clear }));
    expect(handlers.onClear).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: IMPORT_COPY.source.file.template }));
    expect(handlers.onDownloadTemplate).toHaveBeenCalled();
  });

  it('parsing: thay dropzone bằng dòng đang đọc', () => {
    panel({ status: 'parsing', file: { fileName: 'tk.xlsx', fileSize: 1, sheetName: '', sheetRows: [], rows: [] } });
    expect(screen.getByText(/Đang đọc file tk\.xlsx/)).toBeTruthy();
    expect(screen.queryByTestId('import-dropzone')).toBeNull();
  });

  const fileWithDates = (dates: string[]) => ({
    fileName: 'a.xlsx',
    fileSize: 10,
    sheetName: 'S',
    sheetRows: dates.map((date) => ({ 'Ngày đăng ký': date })),
    rows: [],
  });

  it('file được hiểu là tháng/ngày/năm: hiện cảnh báo', () => {
    panel({ file: fileWithDates(['07/15/2026', '07/05/2026']), status: 'sourceReady' });
    expect(screen.getByText(IMPORT_COPY.source.file.monthFirstWarning)).toBeTruthy();
  });

  it('file ngày/tháng/năm: không hiện cảnh báo', () => {
    panel({ file: fileWithDates(['15/07/2026', '05/07/2026']), status: 'sourceReady' });
    expect(screen.queryByText(IMPORT_COPY.source.file.monthFirstWarning)).toBeNull();
  });
});
