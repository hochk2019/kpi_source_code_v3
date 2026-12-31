import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatCount } from '../importWorkspaceFormat';
import type { ImportCommitResult, ImportPreviewSummary as Summary } from '../importWorkspaceTypes';

export interface ImportPreviewSummaryProps {
  summary: Summary;
  mode: 'preview' | 'result';
  result?: ImportCommitResult;
}

interface Card {
  label: string;
  value: number;
  hint?: string;
}

function buildCards(props: ImportPreviewSummaryProps): Card[] {
  const { stats } = IMPORT_COPY.review;
  const { summary, mode, result } = props;
  if (mode === 'result' && result) {
    return [
      { label: IMPORT_COPY.result.stats.imported, value: result.imported },
      { label: IMPORT_COPY.result.stats.updated, value: result.updated },
      { label: IMPORT_COPY.result.stats.skipped, value: Math.max(0, result.skipped - (result.pending ?? 0)) },
      { label: stats.reviewLocked, value: result.reviewLocked, hint: stats.reviewLockedHint },
    ];
  }
  const warnings = summary.warnings ?? 0;
  return [
    { label: stats.received, value: summary.received },
    { label: stats.toInsert, value: summary.toInsert },
    { label: stats.toUpdate, value: summary.toUpdate },
    { label: stats.unchanged, value: summary.unchanged },
    { label: stats.reviewLocked, value: summary.reviewLocked, hint: stats.reviewLockedHint },
    { label: stats.invalid, value: summary.invalid },
    ...(summary.unassigned > 0 ? [{ label: stats.unassigned, value: summary.unassigned }] : []),
    ...(summary.newTaxCodes > 0 ? [{ label: stats.newTaxCodes, value: summary.newTaxCodes }] : []),
    ...(warnings > 0 ? [{ label: stats.warnings, value: warnings }] : []),
  ];
}

export function ImportPreviewSummary(props: ImportPreviewSummaryProps) {
  const cards = buildCards(props);
  const { summary, mode } = props;
  const previewGrid = cards.length > 6 ? 'grid-cols-2 md:grid-cols-4 lg:grid-cols-7' : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6';
  const gridClass = mode === 'result' ? 'grid-cols-2 lg:grid-cols-4' : previewGrid;
  return (
    <div className="space-y-2">
      <dl className={`grid gap-3 ${gridClass}`}>
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-md border border-ds-border-subtle bg-ds-surface-card p-3"
            title={card.hint}
          >
            <dt className="text-xs text-ds-text-secondary">{card.label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-ds-text-primary">
              {formatCount(card.value)}
            </dd>
          </div>
        ))}
      </dl>
      {mode === 'result' && !!props.result?.pending && (
        <p className="text-sm text-ds-warning-text">
          {formatCopy(IMPORT_COPY.pending.count, { count: props.result.pending })}. {IMPORT_COPY.pending.hint}
        </p>
      )}
      {mode === 'preview' && (summary.restored ?? 0) > 0 ? (
        <p className="rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text">
          {formatCopy(IMPORT_COPY.review.restored, { count: summary.restored ?? 0 })}
        </p>
      ) : null}
      {mode === 'preview' && (summary.reviewedFilled ?? 0) > 0 ? (
        <p className="text-sm text-ds-text-secondary">
          {formatCopy(IMPORT_COPY.review.reviewedFilled, { count: summary.reviewedFilled ?? 0 })}
        </p>
      ) : null}
      {mode === 'preview' && summary.filteredByTaxCode > 0 ? (
        <p className="text-sm text-ds-text-secondary">
          {formatCopy(IMPORT_COPY.review.filteredByTaxCode, { count: summary.filteredByTaxCode })}
        </p>
      ) : null}
    </div>
  );
}
