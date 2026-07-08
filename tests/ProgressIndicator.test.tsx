import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, act } from '@testing-library/react';
import { ProgressIndicator, formatElapsed } from '@/components/ecus-sync/ProgressIndicator';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('formatElapsed', () => {
  it('returns "0s" for 0ms', () => {
    expect(formatElapsed(0)).toBe('0s');
  });

  it('returns seconds for durations under 60s', () => {
    expect(formatElapsed(5000)).toBe('5s');
    expect(formatElapsed(59000)).toBe('59s');
  });

  it('returns "Xm Ys" for durations >= 60s', () => {
    expect(formatElapsed(60000)).toBe('1m 0s');
    expect(formatElapsed(125000)).toBe('2m 5s');
  });

  it('returns "0s" for negative values', () => {
    expect(formatElapsed(-1000)).toBe('0s');
  });

  it('floors partial seconds', () => {
    expect(formatElapsed(1999)).toBe('1s');
  });
});

describe('ProgressIndicator', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('renders animated spinner', () => {
    const now = Date.now();
    const { container } = render(<ProgressIndicator startedAt={now} />);
    const spinner = container.querySelector('.animate-spin');
    expect(spinner).toBeInTheDocument();
  });

  it('displays elapsed time', () => {
    const startedAt = Date.now() - 5000; // 5s ago
    render(<ProgressIndicator startedAt={startedAt} />);
    expect(screen.getByText('5s')).toBeInTheDocument();
  });

  it('updates elapsed time every second', () => {
    const startedAt = Date.now();
    render(<ProgressIndicator startedAt={startedAt} />);
    expect(screen.getByText('0s')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText('3s')).toBeInTheDocument();
  });

  it('displays step label when provided', () => {
    render(
      <ProgressIndicator startedAt={Date.now()} stepLabel="Đang truy vấn dữ liệu…" />
    );
    expect(screen.getByText('Đang truy vấn dữ liệu…')).toBeInTheDocument();
  });

  it('does not display step label when not provided', () => {
    const { container } = render(<ProgressIndicator startedAt={Date.now()} />);
    // Only spinner + elapsed should be rendered (no extra text spans for step)
    const texts = container.querySelectorAll('.text-gray-500');
    expect(texts.length).toBe(0);
  });

  it('renders progress bar when progress is provided', () => {
    const { container } = render(
      <ProgressIndicator startedAt={Date.now()} progress={0.75} />
    );
    const progressBar = container.querySelector('[role="progressbar"]');
    expect(progressBar).toBeInTheDocument();
    expect(progressBar).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText('75%')).toBeInTheDocument();
  });

  it('does not render progress bar when progress is undefined', () => {
    const { container } = render(<ProgressIndicator startedAt={Date.now()} />);
    const progressBar = container.querySelector('[role="progressbar"]');
    expect(progressBar).not.toBeInTheDocument();
  });

  it('clamps progress to [0, 1] range', () => {
    const { container } = render(
      <ProgressIndicator startedAt={Date.now()} progress={1.5} />
    );
    const progressBar = container.querySelector('[role="progressbar"]');
    expect(progressBar).toHaveAttribute('aria-valuenow', '100');
  });

  it('shows cancel button when cancellable is true', () => {
    render(<ProgressIndicator startedAt={Date.now()} cancellable={true} />);
    expect(screen.getByText('Hủy')).toBeInTheDocument();
  });

  it('hides cancel button when cancellable is false', () => {
    render(<ProgressIndicator startedAt={Date.now()} cancellable={false} />);
    expect(screen.queryByText('Hủy')).not.toBeInTheDocument();
  });

  it('calls onCancel when cancel button is clicked', () => {
    const onCancel = vi.fn();
    render(
      <ProgressIndicator startedAt={Date.now()} cancellable={true} onCancel={onCancel} />
    );
    screen.getByText('Hủy').click();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('has accessible role="status" and aria-live', () => {
    const { container } = render(<ProgressIndicator startedAt={Date.now()} />);
    expect(container.firstChild).toHaveAttribute('role', 'status');
    expect(container.firstChild).toHaveAttribute('aria-live', 'polite');
  });

  it('cleans up interval on unmount', () => {
    const startedAt = Date.now();
    const { unmount } = render(<ProgressIndicator startedAt={startedAt} />);
    unmount();
    // After unmount, advancing timers should not cause errors
    act(() => {
      vi.advanceTimersByTime(5000);
    });
  });
});
