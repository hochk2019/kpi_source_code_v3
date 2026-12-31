import type { Ref } from 'react';
import { ArrowRight } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { ImportPreview } from '../importWorkspaceTypes';
import { ImportIssuesList } from './ImportIssuesList';
import { PendingRows } from './ImportPending';
import { ImportPreviewSummary } from './ImportPreviewSummary';
import { ImportPreviewTable } from './ImportPreviewTable';
import { ImportWizardFooter } from './ImportWizardFooter';
import { hasWork, type ReviewFilter } from './importWizardMachine';

export interface ImportReviewStepProps {
  preview: ImportPreview;
  filter: ReviewFilter;
  onFilterChange: (f: ReviewFilter) => void;
  headingRef: Ref<HTMLHeadingElement>;
  /** Footer của bước: quay lại bước 1 / sang bước 3. */
  onBack?: () => void;
  onContinue?: () => void;
}

const FILTERS: ReviewFilter[] = ['all', 'insert', 'update', 'unchanged', 'locked'];
const NOTHING_ID = 'import-review-nothing';

export function ImportReviewStep({
  preview,
  filter,
  onFilterChange,
  headingRef,
  onBack,
  onContinue,
}: ImportReviewStepProps) {
  const { review, wizard } = IMPORT_COPY;
  const { summary } = preview;
  const canContinue = hasWork(preview);
  const pending = summary.pending ?? 0;
  const pendingRows = preview.pendingRows ?? [];
  const counts: Record<ReviewFilter, number> = {
    all: summary.received - pending,
    insert: summary.toInsert,
    update: summary.toUpdate,
    unchanged: summary.unchanged,
    locked: summary.reviewLocked,
  };
  const shownForFilter =
    filter === 'all'
      ? preview.rows.length
      : (preview.rowsByAction?.[filter] ?? preview.rows.filter((row) => row.action === filter).length);

  return (
    <section className="space-y-4" aria-labelledby="import-review-heading">
      <h2 id="import-review-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-ds-text-primary">
        {review.title}
      </h2>
      <ImportPreviewSummary summary={summary} mode="preview" />
      {pending > 0 && (
        <details className="space-y-2 text-sm" open={!preview.rows.length}>
          <summary className="cursor-pointer py-3 font-medium text-ds-warning-text">
            {formatCopy(IMPORT_COPY.pending.preview, { count: pending })}
          </summary>
          {pendingRows.length < pending && (
            <p>{formatCopy(IMPORT_COPY.pending.truncated, { shown: pendingRows.length, total: pending })}</p>
          )}
          {pendingRows.length > 0 && <PendingRows rows={pendingRows} />}
        </details>
      )}
      {preview.rowsTruncated ? (
        <ImportErrorSummary
          tone="warning"
          title={formatCopy(review.rowsTruncated, { shown: preview.rows.length, total: counts.all })}
          items={[]}
        />
      ) : null}
      {preview.limited ? <ImportErrorSummary tone="warning" title={review.limited} items={[]} /> : null}
      <ImportIssuesList issues={preview.issues} invalidCount={summary.invalid} truncated={preview.issuesTruncated} />
      <ImportIssuesList severity="warning" issues={preview.issues} invalidCount={summary.warnings ?? 0} truncated={preview.issuesTruncated} />
      {(pending === 0 || preview.rows.length > 0) && <>
      <div className="overflow-x-auto">
        <ToggleGroup
          type="single"
          variant="outline"
          value={filter}
          aria-label={review.filter.ariaLabel}
          onValueChange={(value) => {
            if (value) onFilterChange(value as ReviewFilter);
          }}
        >
          {FILTERS.map((key) => (
            <ToggleGroupItem key={key} value={key} className="whitespace-nowrap px-3">
              {formatCopy(review.filter[key], { count: counts[key] })}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {filter !== 'all' && preview.rowsTruncated && counts[filter] > shownForFilter ? (
        <p className="text-sm text-ds-text-secondary">
          {formatCopy(review.filterTruncated, { shown: shownForFilter, count: counts[filter] })}
        </p>
      ) : null}
      <ImportPreviewTable key={filter} rows={preview.rows} filter={filter} />
      </>}
      {!canContinue ? (
        <p id={NOTHING_ID} className="text-sm text-ds-text-secondary">
          {review.nothingToImport}
        </p>
      ) : null}
      <ImportWizardFooter
        backLabel={wizard.back}
        onBack={onBack}
        primaryLabel={wizard.next}
        primaryIcon={ArrowRight}
        onPrimary={onContinue}
        primaryDisabled={!canContinue}
        primaryDescribedBy={!canContinue ? NOTHING_ID : undefined}
      />
    </section>
  );
}
