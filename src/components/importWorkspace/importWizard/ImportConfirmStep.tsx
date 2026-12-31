import { useRef } from 'react';
import type { Dispatch, Ref } from 'react';
import { PlayCircle } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import { ImportCommitDialog } from './ImportCommitDialog';
import { ImportWizardFooter } from './ImportWizardFooter';
import { hasWork } from './importWizardMachine';
import type { ImportWizardEvent, ImportWizardState } from './importWizardMachine';

export interface ImportConfirmStepProps {
  state: ImportWizardState;
  dispatch: Dispatch<ImportWizardEvent>;
  headingRef: Ref<HTMLHeadingElement>;
  /** Thời điểm bắt đầu ghi (truyền vào để test xác định). */
  now?: () => number;
}

const REASON_MAX = 200;

export function ImportConfirmStep({ state, dispatch, headingRef, now = Date.now }: ImportConfirmStepProps) {
  const { confirm, wizard } = IMPORT_COPY;
  const footerRef = useRef<HTMLDivElement>(null);
  const { preview, source, options } = state;
  const rechecking = state.status === 'validating';
  const dialogOpen = state.status === 'confirmDialog';
  const summary = preview?.summary;
  const restoredCount = summary?.restored ?? 0;
  const skippedRestore = !options.restoreDeleted ? restoredCount : 0;
  const effectiveInsert = summary ? Math.max(0, summary.toInsert - skippedRestore) : 0;
  const skippedUpdates = skippedRestore && summary && 'restoreUpdates' in summary ? Number(summary.restoreUpdates) || 0 : 0;
  const effectiveUpdate = Math.max(0, (summary?.toUpdate ?? 0) - skippedUpdates);
  const waiting = summary?.pending ?? 0;

  const sourceLine =
    source === 'ecus'
      ? formatCopy(confirm.sourceEcus, { from: state.ecus.from, to: state.ecus.to })
      : formatCopy(confirm.sourceFile, { fileName: state.file?.fileName ?? '' });

  const focusStart = () => {
    const buttons = footerRef.current?.querySelectorAll('button');
    buttons?.[buttons.length - 1]?.focus();
  };

  return (
    <section className="space-y-4" aria-labelledby="import-confirm-heading">
      <h2 id="import-confirm-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-ds-text-primary">
        {confirm.title}
      </h2>
      <p className="text-sm text-ds-text-secondary">{sourceLine}</p>
      {summary ? (
        <p className="text-sm text-ds-text-primary">
          {formatCopy(confirm.summaryLine, {
            toInsert: effectiveInsert,
            toUpdate: effectiveUpdate,
            skipped: summary.unchanged + summary.invalid + summary.filteredByTaxCode + skippedRestore + skippedUpdates,
            unchanged: summary.unchanged,
            invalid: summary.invalid,
            filtered: summary.filteredByTaxCode,
            deleted: skippedRestore ? formatCopy(confirm.deletedRows, { count: skippedRestore + skippedUpdates }) : '',
            locked: summary.reviewLocked,
          })}
        </p>
      ) : null}
      {waiting > 0 && (
        <p className="text-sm text-ds-warning-text">{formatCopy(IMPORT_COPY.pending.preview, { count: waiting })}</p>
      )}
      <fieldset className="space-y-3 rounded-md border border-ds-border-subtle p-4" disabled={rechecking}>
        <legend className="px-1 text-sm font-medium text-ds-text-primary">{confirm.optionsTitle}</legend>
        {source === 'file' ? (
          <div className="flex items-start gap-2">
            <Checkbox
              className=""
              id="opt-auto-assign"
              checked={options.autoAssignStaff}
              aria-describedby="opt-auto-assign-hint"
              onCheckedChange={(v) => dispatch({ type: 'OPTIONS_CHANGED', options: { autoAssignStaff: v === true } })}
            />
            <div className="space-y-1">
              <Label className="text-sm" htmlFor="opt-auto-assign">{confirm.autoAssign}</Label>
              <p id="opt-auto-assign-hint" className="text-xs text-ds-text-secondary">
                {confirm.autoAssignHint}
              </p>
            </div>
          </div>
        ) : null}
        {restoredCount > 0 ? (
          <div className="flex items-start gap-2">
            <Checkbox
              className=""
              id="opt-restore-deleted"
              checked={options.restoreDeleted}
              aria-describedby="opt-restore-deleted-hint"
              onCheckedChange={(v) => dispatch({ type: 'OPTIONS_CHANGED', options: { restoreDeleted: v === true } })}
            />
            <div className="space-y-1">
              <Label className="text-sm" htmlFor="opt-restore-deleted">
                {formatCopy(confirm.restoreDeleted, { count: restoredCount })}
              </Label>
              <p id="opt-restore-deleted-hint" className="text-sm text-ds-text-muted">
                {source === 'ecus' ? confirm.ecusDeletedHint : confirm.restoreDeletedHint}
              </p>
            </div>
          </div>
        ) : null}
        <div className="space-y-1">
          <Label className="text-sm" htmlFor="opt-reason">{confirm.reasonLabel}</Label>
          <Textarea
            className=""
            id="opt-reason"
            maxLength={REASON_MAX}
            value={options.reason}
            aria-describedby="opt-reason-counter"
            onChange={(e) => dispatch({ type: 'OPTIONS_CHANGED', options: { reason: e.target.value.slice(0, REASON_MAX) } })}
          />
          <p id="opt-reason-counter" className="text-right text-xs text-ds-text-secondary">
            {formatCopy(confirm.reasonCounter, { count: options.reason.length })}
          </p>
        </div>
      </fieldset>
      {rechecking ? (
        <p role="status" className="text-sm text-ds-text-secondary">
          {confirm.rechecking}
        </p>
      ) : null}
      <div ref={footerRef}>
        <ImportWizardFooter
          backLabel={wizard.back}
          onBack={() => dispatch({ type: 'BACK' })}
          backDisabled={rechecking}
          primaryLabel={waiting && !effectiveInsert && !effectiveUpdate ? IMPORT_COPY.pending.save : confirm.start}
          primaryIcon={PlayCircle}
          onPrimary={() => dispatch({ type: 'OPEN_CONFIRM_DIALOG' })}
          primaryDisabled={rechecking || !hasWork(preview) || effectiveInsert + effectiveUpdate + waiting === 0}
        />
      </div>
      {summary && source ? (
        <ImportCommitDialog
          open={dialogOpen}
          source={source}
          summary={{ ...summary, toUpdate: effectiveUpdate }}
          restoreDeleted={options.restoreDeleted}
          range={{ from: state.ecus.from, to: state.ecus.to }}
          pending={false}
          onConfirm={() => dispatch({ type: 'COMMIT_START', now: now() })}
          onCancel={() => dispatch({ type: 'CLOSE_CONFIRM_DIALOG' })}
          onCloseFocus={focusStart}
        />
      ) : null}
    </section>
  );
}
