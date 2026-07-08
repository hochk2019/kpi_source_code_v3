import { useCallback, useEffect, useRef } from 'react';
import { toast } from '@/shared/toast';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfigPanel } from './ConfigPanel';
import { ControlsBar } from './ControlsBar';
import { ProgressIndicator } from './ProgressIndicator';
import { ErrorPresenter } from './ErrorPresenter';
import { useEcusSyncTab } from '@/hooks/useEcusSyncTab';
import type { EcusSyncConfigDocument } from '@/hooks/useEcusSyncTab';
import type { PreviewRow } from '@/lib/ecusTypes';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface EcusSyncTabProps {
  /** Initial config loaded from parent DataImporter */
  initialConfig?: EcusSyncConfigDocument;
}

// ─── Preview Results Table ───────────────────────────────────────────────────

const TABLE_HEADERS = [
  { key: 'so_tk', label: 'Số TK' },
  { key: 'ngay_dang_ky', label: 'Ngày ĐK' },
  { key: 'loai_hinh', label: 'Loại hình' },
  { key: 'mst', label: 'MST' },
  { key: 'cong_ty', label: 'Công ty' },
  { key: 'muc_hang', label: 'Mục hàng' },
  { key: 'license_count', label: 'GP' },
  { key: 'license_codes', label: 'Mã GP' },
  { key: 'co_count_num', label: 'C/O' },
] as const;

function PreviewResultsTable({ rows }: { rows: PreviewRow[] }) {
  return (
    <div className="flex flex-col gap-2">
      {/* Row count */}
      <p className="text-sm text-muted-foreground">
        Kết quả: <span className="font-medium text-foreground">{rows.length}</span> tờ khai
      </p>

      {/* Scrollable table container */}
      <div className="max-h-[400px] overflow-y-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-[1] border-b bg-muted/50">
            <tr>
              {TABLE_HEADERS.map((h) => (
                <th
                  key={h.key}
                  className="whitespace-nowrap px-3 py-2 text-left font-medium text-muted-foreground"
                >
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row, idx) => (
              <tr key={`${row.so_tk}-${idx}`} className="hover:bg-muted/30">
                <td className="whitespace-nowrap px-3 py-1.5 font-mono text-xs">
                  {row.so_tk}
                </td>
                <td className="whitespace-nowrap px-3 py-1.5">{row.ngay_dang_ky}</td>
                <td className="whitespace-nowrap px-3 py-1.5">{row.loai_hinh}</td>
                <td className="whitespace-nowrap px-3 py-1.5 font-mono text-xs">
                  {row.mst}
                </td>
                <td className="max-w-[200px] truncate px-3 py-1.5" title={row.cong_ty}>
                  {row.cong_ty}
                </td>
                <td className="px-3 py-1.5 text-center">{row.muc_hang}</td>
                <td className="px-3 py-1.5 text-center">{row.license_count}</td>
                <td className="max-w-[120px] truncate px-3 py-1.5" title={row.license_codes}>
                  {row.license_codes}
                </td>
                <td className="px-3 py-1.5 text-center">{row.co_count_num}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Commit Confirmation Dialog ──────────────────────────────────────────────

function CommitConfirmDialog({
  open,
  rowCount,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  rowCount: number;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xác nhận đồng bộ</DialogTitle>
          <DialogDescription>
            Bạn sắp đồng bộ <span className="font-semibold">{rowCount}</span> tờ khai
            vào hệ thống. Thao tác này không thể hoàn tác.
          </DialogDescription>
        </DialogHeader>

        {rowCount > 500 && (
          <p className="text-sm text-amber-600 dark:text-amber-400">
            ⚠️ Số lượng lớn ({rowCount} tờ khai) — quá trình có thể mất vài phút.
          </p>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Hủy
          </Button>
          <Button type="button" variant="default" onClick={onConfirm}>
            Xác nhận đồng bộ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Container ──────────────────────────────────────────────────────────

/**
 * EcusSyncTab — Container component orchestrating the ECUS sync workflow.
 *
 * Vertical layout: ConfigPanel → ControlsBar → Preview results → Commit area
 *
 * Feature: ecus-sync-redesign
 * Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 3.4, 3.6, 5.1, 5.4, 5.5, 8.6
 */
export function EcusSyncTab({ initialConfig }: EcusSyncTabProps) {
  const {
    // Config
    config,
    connectionStatus,
    updateConfig,

    // Controls
    timeout,
    setTimeout: setTimeoutValue,
    period,
    setPeriod,

    // Preview
    previewState,
    previewData,
    previewError,
    startPreview,
    cancelPreview,

    // Commit
    commitState,
    commitError,
    startCommit,
    confirmCommit,
    cancelCommit,

    // Progress
    elapsedMs,
    stepLabel,
    progress,
  } = useEcusSyncTab({ initialConfig });

  // Start epoch for ProgressIndicator (approximated from elapsedMs)
  const startedAt = Date.now() - elapsedMs;

  // Handle commit confirmation — fires confirmCommit and shows success toast on complete
  const handleConfirmCommit = useCallback(() => {
    confirmCommit();
  }, [confirmCommit]);

  // Show success toast when commit succeeds
  const rowCount = previewData?.length ?? 0;

  // We track commitState to show success toast reactively
  // (using a simple pattern since we cannot useEffect with toast easily in strict mode)
  const showSuccessToast = commitState === 'success';

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* ─── Section 1: Config Panel ─── */}
      <ConfigPanel
        config={config.connection}
        connectionStatus={connectionStatus}
        onConfigChange={(patch) => void updateConfig({ connection: { ...config.connection, ...patch } })}
      />

      {/* ─── Visual separator ─── */}
      <div className="border-t" />

      {/* ─── Section 2: Controls Bar ─── */}
      <ControlsBar
        period={period}
        onPeriodChange={setPeriod}
        includeTaxCodes={config.includeTaxCodes ?? []}
        timeout={timeout}
        onTimeoutChange={setTimeoutValue}
        disabled={previewState === 'loading' || commitState === 'loading'}
      />

      {/* ─── Visual separator ─── */}
      <div className="border-t" />

      {/* ─── Section 3: Action area (Preview button + results) ─── */}
      <div className="flex flex-col gap-4">
        {/* Preview button — shown when idle or error */}
        {(previewState === 'idle' || previewState === 'error') && commitState === 'idle' && (
          <div>
            <Button
              type="button"
              onClick={startPreview}
            >
              Xem trước
            </Button>
          </div>
        )}

        {/* Preview loading — Progress Indicator with cancel */}
        {previewState === 'loading' && (
          <ProgressIndicator
            startedAt={startedAt}
            stepLabel={stepLabel}
            progress={progress}
            cancellable
            onCancel={cancelPreview}
          />
        )}

        {/* Preview error */}
        {previewState === 'error' && previewError && (
          <ErrorPresenter error={previewError} onRetry={startPreview} />
        )}

        {/* Preview ready — results table + commit button */}
        {previewState === 'ready' && previewData && (
          <>
            <PreviewResultsTable rows={previewData} />

            {/* Commit area */}
            {commitState === 'idle' && (
              <div className="flex items-center gap-3 border-t pt-4">
                <Button type="button" onClick={startCommit}>
                  Đồng bộ ngay
                </Button>
                <span className="text-sm text-muted-foreground">
                  {rowCount} tờ khai sẽ được đồng bộ
                </span>
              </div>
            )}

            {/* Commit loading — Progress Indicator (no cancel for commit) */}
            {commitState === 'loading' && (
              <div className="border-t pt-4">
                <ProgressIndicator
                  startedAt={startedAt}
                  stepLabel={stepLabel}
                  progress={progress}
                  cancellable={false}
                />
              </div>
            )}

            {/* Commit error */}
            {commitState === 'error' && commitError && (
              <div className="border-t pt-4">
                <ErrorPresenter error={commitError} onRetry={startCommit} />
              </div>
            )}

            {/* Commit success */}
            {showSuccessToast && (
              <CommitSuccessMessage rowCount={rowCount} />
            )}
          </>
        )}
      </div>

      {/* ─── Confirmation Dialog ─── */}
      <CommitConfirmDialog
        open={commitState === 'confirming'}
        rowCount={rowCount}
        onConfirm={handleConfirmCommit}
        onCancel={cancelCommit}
      />
    </div>
  );
}

// ─── Commit Success Message (inline + toast trigger) ─────────────────────────

function CommitSuccessMessage({ rowCount }: { rowCount: number }) {
  // Fire toast on mount
  // Using a ref-based approach to only toast once
  const hasToastedRef = useOnceEffect(() => {
    toast.success(`Đã đồng bộ ${rowCount} tờ khai thành công`);
  });

  void hasToastedRef; // suppress unused warning

  return (
    <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-4 py-3 dark:border-green-800 dark:bg-green-950/30">
      <svg
        className="h-5 w-5 text-green-600"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
      <span className="text-sm font-medium text-green-800 dark:text-green-300">
        Đã đồng bộ {rowCount} tờ khai thành công
      </span>
    </div>
  );
}

// ─── Utility: Fire effect exactly once on mount ──────────────────────────────

function useOnceEffect(fn: () => void) {
  const fired = useRef(false);
  useEffect(() => {
    if (!fired.current) {
      fired.current = true;
      fn();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return fired;
}

export default EcusSyncTab;
