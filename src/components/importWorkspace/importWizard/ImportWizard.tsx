import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { useImportAnnouncer } from '../importAnnouncer';
import type { ImportWorkspaceAccess } from '../importWorkspaceAccess';
import { createImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import type { ImportJob } from '../importWorkspaceTypes';
import { ImportUpdatesDialog } from '../ImportUpdatesDialog';
import { clearActiveImportJob, readActiveImportJob } from './activeImportJobStorage';
import { EcusSourcePanel } from './EcusSourcePanel';
import { ImportConfirmStep } from './ImportConfirmStep';
import { ImportPending } from './ImportPending';
import { ImportProgressStep } from './ImportProgressStep';
import { ImportResultPanel } from './ImportResultPanel';
import { ImportReviewStep } from './ImportReviewStep';
import { ImportSourceStep } from './ImportSourceStep';
import { ImportWizardFooter } from './ImportWizardFooter';
import { ImportWizardStepper } from './ImportWizardStepper';
import { downloadImportTemplate } from './importTemplate';
import { createInitialWizardState, isWizardBusy, stepOf, toYmd } from './importWizardMachine';
import { importWizardReducer } from './importWizardReducer';
import { useImportWizardEffects } from './useImportWizardEffects';
import { useWizardStepFocus } from './useWizardStepFocus';

export interface ImportWizardProps {
  access: ImportWorkspaceAccess;
  currentUser?: { role?: string; permissions?: Record<string, unknown> } | null;
  onCommitted: () => Promise<void>;
  onOpenList: () => void;
  onOpenSettings: () => void;
}

/** Wizard 4 bước nhập dữ liệu: ghép reducer, side-effect, các bước và chân trang. */
export function ImportWizard({ access, onCommitted, onOpenList, onOpenSettings }: ImportWizardProps) {
  const copy = IMPORT_COPY;
  const { announce } = useImportAnnouncer();
  const api = useMemo(() => createImportWorkspaceApi(), []);
  const [state, dispatch] = useReducer(
    (s: ReturnType<typeof createInitialWizardState>, e: Parameters<typeof importWizardReducer>[1]) =>
      importWizardReducer(s, e, access),
    access,
    (a) => createInitialWizardState(a),
  );

  // "Xem trong danh sách" chỉ hiện sau khi onCommitted (làm mới danh sách) xong cho lô hiện tại.
  const batchKey = `${state.requestId}:${state.startedAt}`;
  const batchKeyRef = useRef(batchKey);
  batchKeyRef.current = batchKey;
  const [listReadyKey, setListReadyKey] = useState<string | null>(null);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const handleCommitted = useCallback(async () => {
    const key = batchKeyRef.current;
    try {
      await onCommitted();
    } finally {
      setListReadyKey(key);
    }
  }, [onCommitted]);

  const { connection, handleFileChosen } = useImportWizardEffects(state, dispatch, {
    api,
    onCommitted: handleCommitted,
    announce,
  });
  useUnsavedChangesGuard({ dirty: isWizardBusy(state), message: copy.wizard.leaveWarning });

  const step = stepOf(state);
  const headingRef = useWizardStepFocus(step, announce);
  const fallbackStart = useRef(Date.now());
  const rootRef = useRef<HTMLDivElement>(null);

  // Tiến trình → kết quả không đổi bước nên useWizardStepFocus không chạy; h2 tiến trình bị gỡ làm focus rơi về body (A4).
  const finished = state.status === 'done' || state.status === 'failed';
  const wasFinished = useRef(finished);
  useEffect(() => {
    if (finished && !wasFinished.current) {
      const active = document.activeElement;
      if (!active || active === document.body || rootRef.current?.contains(active)) headingRef.current?.focus();
    }
    wasFinished.current = finished;
  }, [finished, headingRef]);

  // Mount: tiếp tục job ECUS đang chạy (sessionStorage); poll do useImportWizardCommitEffects đảm nhiệm.
  useEffect(() => {
    if (!access.canSyncEcus) return;
    const active = readActiveImportJob();
    if (!active) return;
    const job = { id: active.jobId, startedAt: new Date(active.startedAt).toISOString() } as ImportJob;
    dispatch({ type: 'RESUME_JOB', job, now: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy khi mount
  }, []);

  // Job không còn trên server → bỏ dấu vết để lần mở sau không resume lại.
  useEffect(() => {
    if (state.status === 'failed' && state.error?.code === 'job_not_found') clearActiveImportJob();
  }, [state.status, state.error?.code]);

  const reset = () => {
    clearActiveImportJob();
    setUpdatesOpen(false);
    dispatch({ type: 'RESET', now: Date.now() });
  };

  if (!access.canUploadFile && !access.canSyncEcus) return null;

  const stale = state.error?.code === 'preview_stale';
  // File: jobId nằm trong result; ECUS: id của job đang poll.
  const updatesJobId = state.result?.jobId ?? state.job?.id ?? null;
  const errorBanner = state.error?.stage === 'preview'
    ? <ImportErrorSummary tone="destructive" title={state.error.message} items={[]} />
    : null;

  let body;
  if (state.status === 'committing') {
    body = (
      <ImportProgressStep
        source={state.source ?? 'file'}
        job={state.job}
        startedAt={state.startedAt ?? fallbackStart.current}
        rowCount={state.preview?.fetched ?? state.file?.rows.length ?? 0}
        onRunInBackground={() => dispatch({ type: 'RUN_IN_BACKGROUND' })}
        headingRef={headingRef}
      />
    );
  } else if (state.status === 'done' || state.status === 'failed') {
    body = (
      <ImportResultPanel
        status={state.status}
        source={state.source ?? 'file'}
        result={state.result}
        error={state.error}
        onOpenList={onOpenList}
        onReset={reset}
        onRetry={() => dispatch({ type: 'RETRY' })}
        onBackToReview={() => dispatch({ type: stale ? 'RETRY' : 'BACK' })}
        listReady={listReadyKey === batchKey}
        onShowUpdates={updatesJobId ? () => setUpdatesOpen(true) : undefined}
        headingRef={headingRef}
      />
    );
  } else if (step === 3 && state.preview) {
    body = (
      <>
        {errorBanner}
        <ImportConfirmStep state={state} dispatch={dispatch} headingRef={headingRef} />
      </>
    );
  } else if (step === 2 && state.preview) {
    body = (
      <ImportReviewStep
        preview={state.preview}
        filter={state.reviewFilter}
        onFilterChange={(filter) => dispatch({ type: 'SET_REVIEW_FILTER', filter })}
        headingRef={headingRef}
        onBack={() => dispatch({ type: 'BACK' })}
        onContinue={() => dispatch({ type: 'GO_CONFIRM' })}
      />
    );
  } else {
    const validating = state.status === 'validating';
    body = (
      <>
        <ImportSourceStep
          state={state}
          dispatch={dispatch}
          access={access}
          headingRef={headingRef}
          excel={{
            onFileChosen: (file) => void handleFileChosen(file),
            onClear: () => dispatch({ type: 'CLEAR_FILE' }),
            onDownloadTemplate: () => {
              void downloadImportTemplate().catch(() => announce(copy.errors.unknown));
            },
          }}
          ecusPanel={
            <EcusSourcePanel
              ecus={state.ecus}
              connection={connection}
              fieldErrors={state.fieldErrors}
              onOpenSettings={onOpenSettings}
              onChange={(patch) =>
                dispatch({ type: 'ECUS_PARAMS_CHANGED', patch, today: toYmd(new Date()) })
              }
            />
          }
        />
        {errorBanner}
        <ImportWizardFooter
          backLabel={validating ? copy.source.cancel : undefined}
          onBack={() => dispatch({ type: 'CANCEL_PREVIEW' })}
          primaryLabel={validating ? copy.source.submitting : copy.source.submit}
          primaryIcon={Search}
          primaryBusy={validating}
          primaryDisabled={state.status !== 'sourceReady'}
          onPrimary={() => dispatch({ type: 'SUBMIT_SOURCE' })}
        />
      </>
    );
  }

  return (
    <div ref={rootRef} className="space-y-4">
      <ImportWizardStepper currentStep={step} />
      {state.runInBackground && state.status === 'committing' ? (
        <p role="status" className="text-sm text-ds-text-secondary">
          {copy.progress.backgroundBanner}
        </p>
      ) : null}
      {body}
      {step === 1 || state.status === 'done' ? <ImportPending api={api} /> : null}
      {state.status === 'done' ? (
        <ImportUpdatesDialog
          open={updatesOpen}
          onOpenChange={setUpdatesOpen}
          jobId={updatesJobId}
          source={state.source ?? 'file'}
          updatedCount={state.result?.updated ?? 0}
          api={api}
        />
      ) : null}
    </div>
  );
}
