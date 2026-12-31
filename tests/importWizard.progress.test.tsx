import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

type JobProp = NonNullable<ImportProgressStepProps['job']>;
const ecusJob = (over: Partial<JobProp> = {}): JobProp => ({ id: 'j1', status: 'running', ...over });

const STAGE_LABELS = ['Lấy dữ liệu', 'Đối chiếu', 'Ghi tờ khai', 'Hoàn tất'];
const stageItems = () => screen.getAllByRole('listitem');
/** Trạng thái của mục: đọc từ chữ ẩn cho trình đọc màn hình + aria-current. */
const stageState = (item: HTMLElement) => {
  const text = item.textContent ?? '';
  const kind = text.includes('(đã xong)') ? 'done' : text.includes('(đang làm)') ? 'active' : text.includes('(chưa làm)') ? 'pending' : 'none';
  return { kind, current: item.getAttribute('aria-current') };
};
const expectStages = (expected: Array<'done' | 'active' | 'pending'>) => {
  const items = stageItems();
  expect(items).toHaveLength(4);
  items.forEach((item, i) => {
    expect(item.textContent, `mục ${i + 1}`).toContain(STAGE_LABELS[i]);
    const st = stageState(item);
    expect(st.kind, `mục ${i + 1}`).toBe(expected[i]);
    expect(st.current, `mục ${i + 1} aria-current`).toBe(expected[i] === 'active' ? 'step' : null);
  });
};

describe('ImportProgressStep nguồn ECUS: các bước thật (lô B, design §2.2)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-01T10:00:00'));
  });

  it('B1: connecting → "Đang chuẩn bị…", mục 1 đang làm, mục 2-4 chưa làm', () => {
    render(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'connecting' }) })} />);
    expect(screen.getByText('Đang chuẩn bị…')).toBeTruthy();
    expectStages(['active', 'pending', 'pending', 'pending']);
  });

  it('chưa có job hoặc chưa có step: cũng là "Đang chuẩn bị…" và mục 1 đang làm', () => {
    const { unmount } = render(<ImportProgressStep {...progressProps({ job: null })} />);
    expect(screen.getByText('Đang chuẩn bị…')).toBeTruthy();
    expectStages(['active', 'pending', 'pending', 'pending']);
    unmount();
    render(<ImportProgressStep {...progressProps({ job: ecusJob() })} />);
    expect(screen.getByText('Đang chuẩn bị…')).toBeTruthy();
    expectStages(['active', 'pending', 'pending', 'pending']);
  });

  it('B2: querying, progress 0.05 → "Đang truy vấn dữ liệu ECUS…", aria-valuenow 5', () => {
    render(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'querying', progress: 0.05 }) })} />);
    expect(screen.getByText('Đang truy vấn dữ liệu ECUS…')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('5');
    expectStages(['active', 'pending', 'pending', 'pending']);
  });

  it('B3: planning có fetched 1234 → câu có số vi-VN; mục 1 xong, mục 2 đang làm', () => {
    render(
      <ImportProgressStep
        {...progressProps({ job: ecusJob({ step: 'planning', detail: { stage: 'planning', fetched: 1234 } }) })}
      />,
    );
    expect(screen.getByText('Đang đối chiếu 1.234 tờ với dữ liệu hiện có…')).toBeTruthy();
    expectStages(['done', 'active', 'pending', 'pending']);
  });

  it('B4: planning không có detail → "Đang đối chiếu với dữ liệu hiện có…"', () => {
    render(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'planning' }) })} />);
    expect(screen.getByText('Đang đối chiếu với dữ liệu hiện có…')).toBeTruthy();
  });

  it('B5: writing 25/60, progress 0.49 → dòng trạng thái, mục 3 kèm "25/60 tờ", aria-valuenow 49', () => {
    render(
      <ImportProgressStep
        {...progressProps({
          job: ecusJob({ step: 'writing', progress: 0.49, detail: { stage: 'writing', written: 25, total: 60 } }),
        })}
      />,
    );
    expect(screen.getByText('Đang ghi tờ khai: 25/60')).toBeTruthy();
    expectStages(['done', 'done', 'active', 'pending']);
    const items = stageItems();
    expect(items[2].textContent).toContain('25/60 tờ');
    expect(items[0].textContent).not.toContain('tờ');
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('49');
  });

  it('writing không có số: "Đang ghi tờ khai…" và mục 3 không kèm số tờ', () => {
    render(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'writing' }) })} />);
    expect(screen.getByText('Đang ghi tờ khai…')).toBeTruthy();
    expectStages(['done', 'done', 'active', 'pending']);
    expect(stageItems()[2].textContent).not.toMatch(/\d+\/\d+ tờ/);
  });

  it('B6: finalizing, progress 0.92 → câu hoàn tất; mục 1-3 xong, mục 4 đang làm; aria-valuenow 92', () => {
    render(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'finalizing', progress: 0.92 }) })} />);
    expect(
      screen.getByText('Đang hoàn tất: đăng ký MST mới, đối chiếu giấy phép, ghi nhận máy truyền…'),
    ).toBeTruthy();
    expectStages(['done', 'done', 'done', 'active']);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('92');
  });

  it('B7: step lạ → câu chung hiện có, cả 4 mục chưa làm, không mục nào có aria-current', () => {
    render(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'la' }) })} />);
    expect(screen.getByText('Đang xử lý dữ liệu…')).toBeTruthy();
    expectStages(['pending', 'pending', 'pending', 'pending']);
    expect(document.querySelector('[aria-current]')).toBeNull();
  });

  it('B8: fromSnapshot = true → có dòng dùng lại dữ liệu; false/thiếu → không có', () => {
    const sentence = 'Dùng lại dữ liệu đã xem trước và kiểm tra lại trạng thái khai chính thức, phân luồng.';
    const { rerender } = render(
      <ImportProgressStep {...progressProps({ job: ecusJob({ step: 'planning', fromSnapshot: true }) })} />,
    );
    const line = screen.getByText(sentence);
    expect(line.className).toContain('text-ds-text-secondary');
    rerender(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'planning', fromSnapshot: false }) })} />);
    expect(screen.queryByText(sentence)).toBeNull();
    rerender(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'planning' }) })} />);
    expect(screen.queryByText(sentence)).toBeNull();
  });

  it('mục đang làm có chữ đậm token chính, mục xong dùng token phụ, mục chưa làm dùng token mờ', () => {
    render(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'planning' }) })} />);
    const [done, active, pending] = stageItems();
    expect(active.className).toContain('text-ds-text-primary');
    expect(active.className).toContain('font-semibold');
    expect(done.className).toContain('text-ds-text-secondary');
    expect(pending.className).toContain('text-ds-text-muted');
  });

  it('B10: nguồn file không có danh sách 4 bước, hành vi cũ nguyên vẹn', () => {
    render(<ImportProgressStep {...progressProps({ source: 'file', job: null })} />);
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByText('Đang chuẩn bị…')).toBeNull();
    expect(screen.getByText('Đang ghi 120 tờ khai…')).toBeTruthy();
    expect(screen.getByText('Vui lòng giữ trang này mở cho đến khi hoàn tất.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Chạy nền' })).toBeNull();
  });

  it('danh sách bước là <ol> nằm ngay dưới thanh tiến trình', () => {
    render(<ImportProgressStep {...progressProps({ job: ecusJob({ step: 'querying' }) })} />);
    const list = screen.getByRole('list');
    expect(list.tagName).toBe('OL');
    const bar = screen.getByRole('progressbar');
    expect(bar.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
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

  describe('thất bại nguồn ECUS (lô B, design §2.3)', () => {
    const NOTHING = 'Không có tờ khai nào được ghi.';
    const FINALIZE = 'Tờ khai đã được ghi, nhưng bước hoàn tất gặp lỗi. Hãy mở danh sách tờ khai để kiểm tra.';
    const failedEcus = (error: ImportResultPanelProps['error']) =>
      render(<ImportResultPanel {...resultProps({ status: 'failed', source: 'ecus', result: null, error })} />);

    it('B11: failedStage writing → câu không tờ nào được ghi và "Lỗi ở bước: Ghi tờ khai"', () => {
      failedEcus({ stage: 'commit', code: 'x', failedStage: 'writing', message: 'm' });
      expect(screen.getByText(NOTHING).tagName).toBe('P');
      expect(screen.getByText(NOTHING).className).toContain('text-ds-text-secondary');
      expect(screen.getByText('Lỗi ở bước: Ghi tờ khai')).toBeTruthy();
      expect(screen.queryByText(FINALIZE)).toBeNull();
    });

    it.each([
      ['querying', 'Lấy dữ liệu'],
      ['planning', 'Đối chiếu'],
    ])('failedStage %s → có câu không tờ nào được ghi và tên bước %s', (failedStage, name) => {
      failedEcus({ stage: 'commit', code: 'x', failedStage, message: 'm' });
      expect(screen.getByText(NOTHING)).toBeTruthy();
      expect(screen.getByText(`Lỗi ở bước: ${name}`)).toBeTruthy();
      expect(screen.getAllByText(NOTHING)).toHaveLength(1);
    });

    it('B12: preview_stale không có failedStage → có câu không tờ nào được ghi, không có dòng "Lỗi ở bước"', () => {
      failedEcus({ stage: 'commit', code: 'preview_stale', message: 'm' });
      expect(screen.getByText(NOTHING)).toBeTruthy();
      expect(screen.queryByText(/Lỗi ở bước/)).toBeNull();
    });

    it('B13: failedStage finalizing → câu đã ghi + "Lỗi ở bước: Hoàn tất", KHÔNG có câu không tờ nào được ghi', () => {
      failedEcus({ stage: 'commit', code: 'x', failedStage: 'finalizing', message: 'm' });
      expect(screen.getByText(FINALIZE).tagName).toBe('P');
      expect(screen.getByText('Lỗi ở bước: Hoàn tất')).toBeTruthy();
      expect(screen.queryByText(NOTHING)).toBeNull();
    });

    it('B14: poll_failed (không biết bước) → không thêm câu nào trong ba câu', () => {
      failedEcus({ stage: 'poll', code: 'poll_failed', message: 'm' });
      expect(screen.queryByText(NOTHING)).toBeNull();
      expect(screen.queryByText(FINALIZE)).toBeNull();
      expect(screen.queryByText(/Lỗi ở bước/)).toBeNull();
    });

    it('không có error: không thêm câu nào', () => {
      failedEcus(null);
      expect(screen.queryByText(NOTHING)).toBeNull();
      expect(screen.queryByText(/Lỗi ở bước/)).toBeNull();
    });

    it('failedStage lạ không có tên bước: không bịa dòng "Lỗi ở bước" và không khẳng định gì', () => {
      failedEcus({ stage: 'commit', code: 'x', failedStage: 'zzz', message: 'm' });
      expect(screen.queryByText(/Lỗi ở bước/)).toBeNull();
      expect(screen.queryByText(NOTHING)).toBeNull();
      expect(screen.queryByText(FINALIZE)).toBeNull();
    });

    it('nguồn Excel: chỉ có atomicNote cũ, không có câu mới dù có failedStage', () => {
      render(
        <ImportResultPanel
          {...resultProps({
            status: 'failed',
            source: 'file',
            result: null,
            error: { stage: 'commit', code: 'x', failedStage: 'writing', message: 'm' },
          })}
        />,
      );
      expect(screen.getByText('Không có tờ khai nào được ghi (lô nhập được ghi trong một giao dịch).')).toBeTruthy();
      expect(screen.queryByText(NOTHING)).toBeNull();
      expect(screen.queryByText(/Lỗi ở bước/)).toBeNull();
    });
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

  it('H8: result.deletedSkipped > 0 hiện dòng bỏ qua khôi phục; 0 hoặc thiếu thì không hiện', () => {
    render(<ImportResultPanel {...resultProps({ result: { ...RESULT, deletedSkipped: 1 } })} />);
    const line = screen.getByText('Đã bỏ qua 1 tờ khai đã xóa (không khôi phục).');
    expect(line.tagName).toBe('P');
    expect(line.className).toContain('text-ds-text-primary');

    cleanup();
    render(<ImportResultPanel {...resultProps({ result: { ...RESULT, deletedSkipped: 0 } })} />);
    expect(screen.queryByText(/Đã bỏ qua .* tờ khai đã xóa/)).toBeNull();

    cleanup();
    render(<ImportResultPanel {...resultProps()} />);
    expect(screen.queryByText(/Đã bỏ qua .* tờ khai đã xóa/)).toBeNull();
  });
});
