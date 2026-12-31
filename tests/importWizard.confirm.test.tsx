import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImportCommitDialog } from '@/components/importWorkspace/importWizard/ImportCommitDialog';
import { ImportConfirmStep } from '@/components/importWorkspace/importWizard/ImportConfirmStep';
import {
  createInitialWizardState,
  type ImportWizardState,
} from '@/components/importWorkspace/importWizard/importWizardMachine';
import type { ImportPreview, ImportPreviewSummary } from '@/components/importWorkspace/importWorkspaceTypes';

afterEach(cleanup);

const summary: ImportPreviewSummary = {
  received: 10, toInsert: 3, toUpdate: 2, unchanged: 3, reviewLocked: 1, invalid: 1, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0,
};

function makeState(over: Partial<ImportWizardState> = {}): ImportWizardState {
  const base = createInitialWizardState({ canUploadFile: true, canSyncEcus: true });
  const preview = { source: 'file', summary, rows: [], rowsTruncated: false, limited: false, issues: [], issuesTruncated: false } as unknown as ImportPreview;
  return {
    ...base,
    status: 'confirm',
    source: 'file',
    file: { fileName: 'a.xlsx', fileSize: 1, sheetName: 'S', sheetRows: [], rows: [] },
    preview,
    ...over,
  };
}

function setup(state: ImportWizardState) {
  const dispatch = vi.fn();
  const ui = (s: ImportWizardState) => (
    <ImportConfirmStep state={s} dispatch={dispatch} headingRef={createRef<HTMLHeadingElement>()} now={() => 123} />
  );
  const view = render(ui(state));
  return { dispatch, rerender: (s: ImportWizardState) => view.rerender(ui(s)) };
}

describe('ImportConfirmStep', () => {
  it('nguồn file: hiện checkbox auto-assign mặc định bật, đổi phát OPTIONS_CHANGED; không có Upsert/Ghi đè', () => {
    const { dispatch } = setup(makeState());
    const box = screen.getByRole('checkbox', { name: /Tự gán nhân viên/ });
    expect(box.getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByText(/upsert|ghi đè/i)).toBeNull();
    expect(screen.getByText(/Sẽ thêm mới 3 · cập nhật 2/)).toBeTruthy();
    fireEvent.click(box);
    expect(dispatch).toHaveBeenCalledWith({ type: 'OPTIONS_CHANGED', options: { autoAssignStaff: false } });
  });

  it('nguồn ECUS: ẩn checkbox auto-assign', () => {
    setup(makeState({ source: 'ecus', file: null }));
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(document.getElementById('opt-reason')).toBeTruthy();
  });

  it('ghi chú giới hạn 200 ký tự và phát OPTIONS_CHANGED', () => {
    const { dispatch } = setup(makeState());
    const area = document.getElementById('opt-reason') as HTMLTextAreaElement;
    expect(area.maxLength).toBe(200);
    fireEvent.change(area, { target: { value: 'lô 1' } });
    expect(dispatch).toHaveBeenCalledWith({ type: 'OPTIONS_CHANGED', options: { reason: 'lô 1' } });
  });

  it('nút Bắt đầu nhập phát OPEN_CONFIRM_DIALOG; đang kiểm tra lại thì khóa', () => {
    const { dispatch, rerender } = setup(makeState());
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu nhập' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'OPEN_CONFIRM_DIALOG' });
    rerender(makeState({ status: 'validating', revalidateTarget: 'confirm' }));
    expect((screen.getByRole('button', { name: 'Bắt đầu nhập' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('kiểm tra lại');
  });

  it('dialog mở khi confirmDialog; xác nhận phát COMMIT_START; hủy phát CLOSE_CONFIRM_DIALOG', () => {
    const { dispatch } = setup(makeState({ status: 'confirmDialog' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByText('Xác nhận nhập 5 tờ khai')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Nhập dữ liệu' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'COMMIT_START', now: 123 });
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'CLOSE_CONFIRM_DIALOG' });
  });

  it('đóng dialog trả focus về nút Bắt đầu nhập', async () => {
    const { rerender } = setup(makeState({ status: 'confirmDialog' }));
    rerender(makeState({ status: 'confirm' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bắt đầu nhập' })));
  });

  it('H4: ECUS mặc định bỏ qua tờ đã xóa, file giữ lựa chọn hiện hành, 0 thì ẩn', () => {
    const restoredSummary = { ...summary, toInsert: 123, restored: 1 };
    const { dispatch, rerender } = setup(
      makeState({ source: 'ecus', file: null, options: { autoAssignStaff: true, restoreDeleted: false, reason: '' }, preview: { source: 'ecus', summary: restoredSummary } as unknown as ImportPreview }),
    );
    const box = screen.getByRole('checkbox', {
      name: 'Khôi phục 1 tờ khai đã xóa (vẫn còn trong dữ liệu nguồn)',
    });
    expect(box.getAttribute('aria-checked')).toBe('false');
    const hint = screen.getByText(/Tờ đã xóa vĩnh viễn sẽ được nhập lại từ ECUS/);
    expect(hint.className).toContain('text-sm');
    expect(hint.className).toContain('text-ds-text-muted');
    fireEvent.click(box);
    expect(dispatch).toHaveBeenCalledWith({ type: 'OPTIONS_CHANGED', options: { restoreDeleted: true } });

    rerender(makeState({ source: 'file', preview: { source: 'file', summary: restoredSummary } as unknown as ImportPreview }));
    expect(
      screen.getByRole('checkbox', { name: 'Khôi phục 1 tờ khai đã xóa (vẫn còn trong dữ liệu nguồn)' }),
    ).toBeTruthy();

    rerender(makeState({ source: 'ecus', file: null, preview: { source: 'ecus', summary: { ...summary, restored: 0 } } as unknown as ImportPreview }));
    expect(screen.queryByRole('checkbox', { name: /Khôi phục .* tờ khai đã xóa/ })).toBeNull();
  });

  it('không cho chạy lô rỗng khi toàn bộ tờ ECUS đã xóa và chưa chọn khôi phục', () => {
    setup(makeState({ source: 'ecus', file: null, options: { autoAssignStaff: true, restoreDeleted: false, reason: '' },
      preview: { source: 'ecus', summary: { ...summary, toInsert: 1, toUpdate: 1, restored: 1, restoreUpdates: 1 } } as unknown as ImportPreview }));
    expect(screen.getByText(/Sẽ thêm mới 0 · cập nhật 0/)).toBeTruthy();
    expect(screen.getByText(/thuộc tờ đã xóa 2/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Bắt đầu nhập' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('H5: bỏ chọn khôi phục trừ số tờ bị bỏ khỏi dòng tổng và hộp thoại xác nhận', () => {
    const restoredSummary = { ...summary, toInsert: 123, toUpdate: 2, restored: 1 };
    const base = createInitialWizardState({ canUploadFile: true, canSyncEcus: true });
    setup(
      makeState({
        status: 'confirmDialog',
        source: 'file',
        options: { ...base.options, restoreDeleted: false },
        preview: { source: 'file', summary: restoredSummary } as unknown as ImportPreview,
      }),
    );
    expect(screen.getByText(/Sẽ thêm mới 122 · cập nhật 2/)).toBeTruthy();
    expect(screen.getByText('Xác nhận nhập 124 tờ khai')).toBeTruthy();
    expect(screen.getByText(/Hệ thống sẽ thêm mới 122 và cập nhật 2 tờ khai/)).toBeTruthy();
  });
});

describe('ImportCommitDialog', () => {
  it('không dùng câu "không thể hoàn tác"; nguồn ECUS mô tả khoảng ngày', () => {
    render(
      <ImportCommitDialog open source="ecus" summary={summary} range={{ from: '2026-05-01', to: '2026-05-07' }} onConfirm={vi.fn()} onCancel={vi.fn()} pending={false} />,
    );
    const dlg = screen.getByRole('alertdialog');
    expect(dlg.textContent).not.toMatch(/không thể hoàn tác/i);
    expect(dlg.textContent).toContain('01/05/2026');
    expect(dlg.textContent).toContain('07/05/2026');
  });

  it('pending: khóa 2 nút, Esc không đóng, không gửi trùng', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ImportCommitDialog open source="file" summary={summary} onConfirm={onConfirm} onCancel={onCancel} pending />);
    const ok = screen.getByRole('button', { name: 'Nhập dữ liệu' }) as HTMLButtonElement;
    const cancel = screen.getByRole('button', { name: 'Hủy' }) as HTMLButtonElement;
    expect(ok.disabled && cancel.disabled).toBe(true);
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    fireEvent.click(ok);
    expect(onCancel).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('bấm xác nhận hai lần chỉ gọi onConfirm một lần', () => {
    const onConfirm = vi.fn();
    render(<ImportCommitDialog open source="file" summary={summary} onConfirm={onConfirm} onCancel={vi.fn()} pending={false} />);
    const ok = screen.getByRole('button', { name: 'Nhập dữ liệu' });
    fireEvent.click(ok);
    fireEvent.click(ok);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('restoreDeleted = false trừ summary.restored khỏi số thêm mới và tổng trong hộp thoại', () => {
    render(
      <ImportCommitDialog
        open
        source="file"
        summary={{ ...summary, toInsert: 123, toUpdate: 2, restored: 1 }}
        restoreDeleted={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        pending={false}
      />,
    );
    expect(screen.getByText('Xác nhận nhập 124 tờ khai')).toBeTruthy();
    expect(screen.getByText(/Hệ thống sẽ thêm mới 122 và cập nhật 2 tờ khai/)).toBeTruthy();
  });
});
