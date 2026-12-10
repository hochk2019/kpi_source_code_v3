import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ImportProgressStep,
  type ImportProgressStepProps,
} from '@/components/importWorkspace/importWizard/ImportProgressStep';
import { ImportResultPanel } from '@/components/importWorkspace/importWizard/ImportResultPanel';
import type { ImportResultPanelProps } from '@/components/importWorkspace/importWizard/ImportResultPanel';
import type { ImportCommitResult } from '@/components/importWorkspace/importWorkspaceTypes';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function progressProps(over: Partial<ImportProgressStepProps> = {}): ImportProgressStepProps {
  return {
    source: 'ecus',
    job: { id: 'j1', status: 'running' },
    startedAt: Date.now(),
    rowCount: 120,
    onRunInBackground: vi.fn(),
    headingRef: createRef<HTMLHeadingElement>(),
    ...over,
  };
}

describe('ImportProgressStep', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-01T10:00:00'));
  });

  it('elapsed tăng mỗi giây và interval không bị tạo lại khi re-render', () => {
    const spy = vi.spyOn(globalThis, 'setInterval');
    const startedAt = Date.now();
    const props = progressProps({ startedAt });
    const { rerender } = render(<ImportProgressStep {...props} />);
    expect(screen.getByText(/Đã chạy 00:00/)).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText(/Đã chạy 00:03/)).toBeTruthy();
    const before = spy.mock.calls.length;
    rerender(<ImportProgressStep {...props} job={{ id: 'j1', status: 'running', step: 'querying' }} />);
    rerender(<ImportProgressStep {...props} rowCount={999} />);
    expect(spy.mock.calls.length).toBe(before);
  });

  it('progressbar determinate có aria-valuenow', () => {
    render(<ImportProgressStep {...progressProps({ job: { id: 'j', status: 'running', progress: 0.456 } })} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('46');
  });

  it('progressbar indeterminate không có aria-valuenow, có aria-valuetext', () => {
    render(<ImportProgressStep {...progressProps({ job: { id: 'j', status: 'running', progress: 7 } })} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    expect(bar.getAttribute('aria-valuetext')).toBe('Đang xử lý, chưa xác định tiến độ');
  });

  it('nhãn bước theo job.step, fallback khi bước lạ', () => {
    const { rerender } = render(<ImportProgressStep {...progressProps({ job: { id: 'j', status: 'running', step: 'querying' } })} />);
    expect(screen.getByText('Đang truy vấn dữ liệu ECUS…')).toBeTruthy();
    rerender(<ImportProgressStep {...progressProps({ job: { id: 'j', status: 'running', step: 'zzz' } })} />);
    expect(screen.getByText('Đang xử lý dữ liệu…')).toBeTruthy();
  });

  it('ECUS có nút Chạy nền; Excel chỉ hiện lời nhắc giữ trang', () => {
    const onRunInBackground = vi.fn();
    const { unmount } = render(<ImportProgressStep {...progressProps({ onRunInBackground })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Chạy nền' }));
    expect(onRunInBackground).toHaveBeenCalledTimes(1);
    unmount();
    render(<ImportProgressStep {...progressProps({ source: 'file', job: null })} />);
    expect(screen.queryByRole('button', { name: 'Chạy nền' })).toBeNull();
    expect(screen.getByText('Vui lòng giữ trang này mở cho đến khi hoàn tất.')).toBeTruthy();
    expect(screen.getByText('Đang ghi 120 tờ khai…')).toBeTruthy();
  });
});

const RESULT: ImportCommitResult = {
  fetched: 50,
  imported: 11,
  updated: 22,
  skipped: 33,
  reviewLocked: 4,
  runAt: '2026-05-01T03:00:00.000Z',
  actor: 'an.nguyen',
  reason: '',
  jobId: 'job-77',
};

function resultProps(over: Partial<ImportResultPanelProps> = {}): ImportResultPanelProps {
  return {
    status: 'done',
    source: 'ecus',
    result: RESULT,
    error: null,
    onOpenList: vi.fn(),
    onReset: vi.fn(),
    onRetry: vi.fn(),
    onBackToReview: vi.fn(),
    headingRef: createRef<HTMLHeadingElement>(),
    ...over,
  };
}

describe('ImportResultPanel', () => {
  it('done hiện đúng 4 số từ result của server cùng meta lô', () => {
    const props = resultProps();
    render(<ImportResultPanel {...props} />);
    expect(screen.getByRole('heading', { name: 'Nhập dữ liệu hoàn tất' })).toBeTruthy();
    for (const [label, value] of [
      ['Thêm mới', '11'],
      ['Cập nhật', '22'],
      ['Bỏ qua', '33'],
      ['Bị khóa', '4'],
    ]) {
      expect(screen.getByText(label).nextElementSibling?.textContent).toBe(value);
    }
    expect(screen.getByText(/job-77/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xem trong danh sách' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nhập lô khác' }));
    expect(props.onOpenList).toHaveBeenCalledTimes(1);
    expect(props.onReset).toHaveBeenCalledTimes(1);
  });

  it('mstRegistration.added = 2: hiện câu đã thêm và link mở danh sách chờ gán', () => {
    render(<ImportResultPanel {...resultProps({ result: { ...RESULT, mstRegistration: { added: 2, failed: false } } })} />);

    expect(screen.getByText('Đã thêm 2 MST mới vào danh sách chờ gán')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Mở danh sách chờ gán' });
    expect(link.getAttribute('href')).toBe('?tab=mst-hq&mstTab=mst&state=pending');
  });

  it('mstRegistration.failed = true: hiện hướng dẫn quét MST thủ công', () => {
    render(<ImportResultPanel {...resultProps({ result: { ...RESULT, mstRegistration: { added: 0, failed: true } } })} />);

    expect(screen.getByText('Chưa thêm được MST mới vào danh sách gán. Vào Gán MST, mở Công cụ, chọn Quét MST từ tờ khai.')).toBeTruthy();
  });

  it('không hiển thị thành công khi result là null', () => {
    render(<ImportResultPanel {...resultProps({ result: null })} />);
    expect(screen.queryByText('Nhập dữ liệu hoàn tất')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Xem trong danh sách' })).toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('failed hiện thông báo, mã lỗi và các nút hành động', () => {
    const props = resultProps({
      status: 'failed',
      result: null,
      error: { stage: 'commit', code: 'server_error', message: 'Máy chủ gặp lỗi' },
    });
    render(<ImportResultPanel {...props} />);
    expect(screen.getByRole('alert').textContent).toContain('Máy chủ gặp lỗi');
    expect(screen.getByText('Mã lỗi: server_error')).toBeTruthy();
    expect(screen.queryByText(/Không có tờ khai nào được ghi/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại xác nhận' }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
    expect(props.onBackToReview).toHaveBeenCalledTimes(1);
  });

  it('nguồn Excel lỗi hiện atomicNote', () => {
    render(
      <ImportResultPanel
        {...resultProps({ status: 'failed', source: 'file', result: null, error: { stage: 'commit', code: 'x', message: 'Lỗi' } })}
      />,
    );
    expect(screen.getByText(/Không có tờ khai nào được ghi/)).toBeTruthy();
  });

  it('preview_stale đổi nút "Quay lại xác nhận" thành "Kiểm tra lại"', () => {
    const props = resultProps({
      status: 'failed',
      result: null,
      error: { stage: 'commit', code: 'preview_stale', message: 'Dữ liệu đã thay đổi' },
    });
    render(<ImportResultPanel {...props} />);
    expect(screen.queryByRole('button', { name: 'Quay lại xác nhận' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    expect(props.onBackToReview).toHaveBeenCalledTimes(1);
  });

  it('heading nhận ref để focus', () => {
    function Host() {
      const [ref] = useState(() => createRef<HTMLHeadingElement>());
      return <ImportResultPanel {...resultProps({ headingRef: ref })} />;
    }
    render(<Host />);
    expect(screen.getByRole('heading').getAttribute('tabindex')).toBe('-1');
  });

  it('licenseReconcile changed 4 + stamped 6: hiện một dòng tổng kết đối chiếu giấy phép', () => {
    render(
      <ImportResultPanel
        {...resultProps({
          result: {
            ...RESULT,
            licenseReconcile: {
              checked: 10, changed: 4, stamped: 6, skippedNoSource: 0, skippedReviewed: 0,
              skippedManual: 0, skippedBeforeApplyFrom: 0, alreadyCurrent: 0,
              ruleStamp: 'rv2@2026-11-01', ruleSetName: 'Rule v2', failed: null,
            },
          },
        })}
      />,
    );

    expect(screen.getByText('Giấy phép: đã đối chiếu 10 tờ khai, 4 tờ đổi số giấy phép.')).toBeTruthy();
  });

  it('licenseReconcile.failed: hiện câu cảnh báo kèm hướng dẫn với token warning', () => {
    render(
      <ImportResultPanel
        {...resultProps({
          result: {
            ...RESULT,
            licenseReconcile: {
              checked: 0, changed: 0, stamped: 0, skippedNoSource: 0, skippedReviewed: 0,
              skippedManual: 0, skippedBeforeApplyFrom: 0, alreadyCurrent: 0,
              ruleStamp: '', ruleSetName: '', failed: 'Chưa đọc được bộ quy tắc KPI nên chưa đối chiếu giấy phép.',
            },
          },
        })}
      />,
    );

    const line = screen.getByText(/Giấy phép: chưa đối chiếu được/);
    expect(line.textContent).toBe(
      'Giấy phép: chưa đối chiếu được (Chưa đọc được bộ quy tắc KPI nên chưa đối chiếu giấy phép.). Vào Tờ khai › Công cụ › Đối chiếu lại kỳ này.',
    );
    expect(line.className).toContain('text-ds-warning-text');
  });

  it('không có licenseReconcile (job cũ): không hiện dòng giấy phép nào', () => {
    render(<ImportResultPanel {...resultProps()} />);
    expect(screen.queryByText(/Giấy phép:/)).toBeNull();
  });

  // spec unknown-type-codes R4.2: dòng cảnh báo loại hình chưa có trong quy tắc KPI.
  it('unknownTypeCodes không rỗng: hiện câu cảnh báo kèm mã, số lượng và link tới trang quy tắc', () => {
    render(
      <ImportResultPanel
        {...resultProps({
          result: { ...RESULT, unknownTypeCodes: [{ code: 'E54', count: 2 }, { code: 'X99', count: 1 }] },
        })}
      />,
    );

    const line = screen.getByText(/Có loại hình chưa có trong quy tắc KPI/);
    expect(line.textContent).toBe(
      'Có loại hình chưa có trong quy tắc KPI: E54 (2), X99 (1). Các tờ khai này đang được 0 điểm phần loại hình cho tới khi được thêm vào quy tắc.',
    );
    expect(line.className).toContain('text-ds-warning-text');
    const link = screen.getByRole('link', { name: 'Thêm vào quy tắc' });
    expect(link.getAttribute('href')).toBe('?tab=rules');
  });

  it('một mã thì không kèm số lượng trong ngoặc', () => {
    render(
      <ImportResultPanel
        {...resultProps({ result: { ...RESULT, unknownTypeCodes: [{ code: 'E54', count: 1 }] } })}
      />,
    );
    expect(screen.getByText(/Có loại hình chưa có trong quy tắc KPI: E54\./)).toBeTruthy();
  });

  it('không có unknownTypeCodes hoặc rỗng: không hiện dòng cảnh báo nào', () => {
    render(<ImportResultPanel {...resultProps()} />);
    expect(screen.queryByText(/Có loại hình chưa có trong quy tắc KPI/)).toBeNull();

    cleanup();
    render(<ImportResultPanel {...resultProps({ result: { ...RESULT, unknownTypeCodes: [] } })} />);
    expect(screen.queryByText(/Có loại hình chưa có trong quy tắc KPI/)).toBeNull();
  });
});
