import React, { useEffect, useState } from 'react';

export interface ProgressIndicatorProps {
  /** Start epoch (ms) for elapsed calculation */
  startedAt: number;
  /** Current step label, e.g. "Đang truy vấn dữ liệu…" */
  stepLabel?: string;
  /** Optional progress fraction [0, 1] */
  progress?: number;
  /** Whether the cancel button is shown */
  cancellable?: boolean;
  onCancel?: () => void;
}

/**
 * Formats elapsed milliseconds into a human-readable Vietnamese string.
 * Returns "Xs" for durations under 60s, "Xm Ys" otherwise.
 */
export function formatElapsed(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

/**
 * ProgressIndicator — displays spinner, elapsed time, step label,
 * optional progress bar, and cancel button during async operations.
 */
export function ProgressIndicator({
  startedAt,
  stepLabel,
  progress,
  cancellable = false,
  onCancel,
}: ProgressIndicatorProps) {
  const [elapsedMs, setElapsedMs] = useState(() => Date.now() - startedAt);

  useEffect(() => {
    // Update elapsed immediately on mount / startedAt change
    setElapsedMs(Date.now() - startedAt);

    const interval = setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 1000);

    return () => clearInterval(interval);
  }, [startedAt]);

  const progressPercent =
    progress != null ? Math.round(Math.min(1, Math.max(0, progress)) * 100) : null;

  return (
    <div
      className="flex flex-col items-center gap-3 rounded border bg-white p-6"
      role="status"
      aria-live="polite"
      aria-label="Đang xử lý"
    >
      {/* Spinner */}
      <div
        className="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600"
        aria-hidden="true"
      />

      {/* Elapsed time */}
      <span className="text-sm font-medium text-gray-700">
        {formatElapsed(elapsedMs)}
      </span>

      {/* Step label */}
      {stepLabel && (
        <span className="text-sm text-gray-500">{stepLabel}</span>
      )}

      {/* Progress bar */}
      {progressPercent != null && (
        <div className="w-full max-w-xs">
          <div className="h-2 w-full rounded-full bg-gray-200">
            <div
              className="h-2 rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            />
          </div>
          <span className="mt-1 block text-center text-xs text-gray-500">
            {progressPercent}%
          </span>
        </div>
      )}

      {/* Cancel button */}
      {cancellable && (
        <button
          type="button"
          onClick={onCancel}
          className="mt-2 rounded border border-red-200 px-4 py-1.5 text-sm text-red-600 hover:bg-red-50"
        >
          Hủy
        </button>
      )}
    </div>
  );
}

export default ProgressIndicator;
