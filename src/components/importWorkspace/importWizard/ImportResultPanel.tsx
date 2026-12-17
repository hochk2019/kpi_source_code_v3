import type { Ref } from 'react';
import { ChevronLeft, FileDiff, ListChecks, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatDateTime } from '../importWorkspaceFormat';
import type { ImportCommitResult, ImportPreviewSummary as Summary } from '../importWorkspaceTypes';
import { ImportPreviewSummary } from './ImportPreviewSummary';
import type { ImportSourceKind, ImportUiError } from './importWizardMachine';
import { OPERATOR_COPY } from '@/components/declarations/operator/operatorCopy.js';
import { syncOperatorsLine } from '@/components/declarations/operator/operatorState.js';
import { formatUnknownTypeCodes } from '@/lib/unknownTypeCodes.js';

export interface ImportResultPanelProps {
  status: 'done' | 'failed';
  source: ImportSourceKind;
  result: ImportCommitResult | null;
  error: ImportUiError | null;
  onOpenList: () => void;
  onReset: () => void;
  onRetry: () => void;
  onBackToReview: () => void;
  /** false: chưa làm mới danh sách xong → ẩn nút mở danh sách (mặc định true). */
  listReady?: boolean;
  /** Có (và updated > 0) → liên kết "Xem chi tiết cập nhật". */
  onShowUpdates?: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}

const EMPTY_SUMMARY: Summary = {
  received: 0,
  toInsert: 0,
  toUpdate: 0,
  unchanged: 0,
  reviewLocked: 0,
  invalid: 0,
  filteredByTaxCode: 0,
  unassigned: 0,
  newTaxCodes: 0,
};

const BTN = 'h-11 sm:h-9';

const FAILED_STAGE_COPY_KEY = {
  querying: 'fetch',
  planning: 'plan',
  writing: 'write',
  finalizing: 'finish',
} as const;

/** Câu giải thích thất bại nguồn ECUS (design §2.3); không biết bước thì không khẳng định gì. */
function ecusFailureNotes(error: ImportUiError | null): string[] {
  if (!error) return [];
  const { result: copy, progress } = IMPORT_COPY;
  const stage = error.failedStage;
  const stageKey = stage && Object.prototype.hasOwnProperty.call(FAILED_STAGE_COPY_KEY, stage)
    ? FAILED_STAGE_COPY_KEY[stage as keyof typeof FAILED_STAGE_COPY_KEY]
    : null;
  const notes: string[] = [];
  if (stage === 'finalizing') {
    notes.push(copy.ecusFinalizeFailed);
  } else if (stage === 'querying' || stage === 'planning' || stage === 'writing' || error.code === 'preview_stale') {
    notes.push(copy.ecusNothingWritten);
  }
  if (stageKey) notes.push(formatCopy(copy.failedStage, { stage: progress.stages[stageKey] }));
  return notes;
}

export function ImportResultPanel({
  status,
  source,
  result,
  error,
  onOpenList,
  onReset,
  onRetry,
  onBackToReview,
  listReady = true,
  onShowUpdates,
  headingRef,
}: ImportResultPanelProps) {
  const { result: copy } = IMPORT_COPY;
  // Không bao giờ báo thành công khi server chưa trả `result` (nghiệm thu 7.15).
  const succeeded = status === 'done' && result !== null;
  const stale = error?.code === 'preview_stale';
  const failureNotes = source === 'ecus' ? ecusFailureNotes(error) : [];
  const registration = result?.mstRegistration;
  const licenseReconcile = result?.licenseReconcile;
  const operators = result?.operators ?? null;
  // spec unknown-type-codes R4.2: cảnh báo mã loại hình chưa có trong quy tắc KPI của lô vừa nhập.
  const unknownTypeCodes = result?.unknownTypeCodes?.length ? result.unknownTypeCodes : null;

  const importAnother = (
    <Button type="button" variant="outline" className={BTN} onClick={onReset}>
      <RotateCcw className="size-4" aria-hidden="true" />
      {copy.importAnother}
    </Button>
  );

  return (
    <section className="space-y-4" aria-labelledby="import-result-heading">
      <h2 id="import-result-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-ds-text-primary">
        {succeeded ? copy.doneTitle : copy.failedTitle}
      </h2>
      {succeeded ? (
        <>
          <ImportPreviewSummary summary={EMPTY_SUMMARY} mode="result" result={result} />
          <p className="text-sm text-ds-text-secondary">
            {formatCopy(copy.meta, {
              jobId: result.jobId ?? '—',
              time: formatDateTime(result.runAt),
              actor: result.actor || '—',
            })}
          </p>
          {(result.deletedSkipped ?? 0) > 0 ? (
            <p className="text-sm text-ds-text-primary">
              {formatCopy(copy.deletedSkipped, { count: result.deletedSkipped ?? 0 })}
            </p>
          ) : null}
          {registration && (registration.added > 0 || registration.failed) ? (
            <div className="space-y-1">
              {registration.added > 0 ? (
                <>
                  <p className="text-sm text-ds-text-primary">
                    {formatCopy(copy.mstRegistered, { count: registration.added })}
                  </p>
                  <a href="?tab=mst-hq&mstTab=mst&state=pending" className="inline-block text-sm underline underline-offset-2">
                    {copy.openPendingMst}
                  </a>
                </>
              ) : null}
              {registration.failed ? (
                <p className="text-sm text-ds-text-secondary">{copy.mstRegistrationFailed}</p>
              ) : null}
            </div>
          ) : null}
          {operators ? (
            <div className="space-y-1" data-testid="import-result-operators">
              <p className="text-sm text-ds-text-primary">{syncOperatorsLine(operators, OPERATOR_COPY.sync)}</p>
              {operators.failed ? <p className="text-sm text-ds-warning-text">{operators.failed}</p> : null}
            </div>
          ) : null}
          {licenseReconcile ? (
            licenseReconcile.failed ? (
              <p className="text-sm text-ds-warning-text">
                {formatCopy(copy.licenseReconcileFailed, { reason: licenseReconcile.failed })}
              </p>
            ) : (
              <p className="text-sm text-ds-text-primary">
                {formatCopy(copy.licenseReconciled, {
                  total: licenseReconcile.changed + licenseReconcile.stamped + licenseReconcile.alreadyCurrent,
                  changed: licenseReconcile.changed,
                })}
              </p>
            )
          ) : null}
          {unknownTypeCodes ? (
            <div className="space-y-1" data-testid="import-result-unknown-type-codes">
              <p className="text-sm text-ds-warning-text">
                {formatCopy(copy.unknownTypeCodes, { codes: formatUnknownTypeCodes(unknownTypeCodes) })}
              </p>
              <a href="?tab=rules" className="inline-block text-sm underline underline-offset-2">
                {copy.openRules}
              </a>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {listReady ? (
              <Button type="button" className={BTN} onClick={onOpenList}>
                <ListChecks className="size-4" aria-hidden="true" />
                {copy.openList}
              </Button>
            ) : null}
            {importAnother}
            {onShowUpdates && result.updated > 0 ? (
              <Button type="button" variant="link" className={BTN} onClick={onShowUpdates}>
                <FileDiff className="size-4" aria-hidden="true" />
                {IMPORT_COPY.updates.open}
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <ImportErrorSummary
            tone="destructive"
            title={error?.message || IMPORT_COPY.errors.unknown}
            items={error?.code ? [{ message: formatCopy(copy.errorCode, { code: error.code }) }] : []}
          />
          {source === 'file' ? <p className="text-sm text-ds-text-secondary">{copy.atomicNote}</p> : null}
          {failureNotes.map((note) => (
            <p key={note} className="text-sm text-ds-text-secondary">
              {note}
            </p>
          ))}
          <div className="flex flex-wrap gap-2">
            {stale ? null : (
              <Button type="button" className={BTN} onClick={onRetry}>
                <RefreshCw className="size-4" aria-hidden="true" />
                {copy.retry}
              </Button>
            )}
            <Button type="button" variant="outline" className={BTN} onClick={onBackToReview}>
              {stale ? <RefreshCw className="size-4" aria-hidden="true" /> : <ChevronLeft className="size-4" aria-hidden="true" />}
              {stale ? copy.recheck : copy.backToReview}
            </Button>
            {importAnother}
          </div>
        </>
      )}
    </section>
  );
}
