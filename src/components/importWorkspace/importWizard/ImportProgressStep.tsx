import type { Ref } from 'react';
import { Check, Circle, LoaderCircle, MoveRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatCount, formatDuration } from '../importWorkspaceFormat';
import type { ImportSourceKind, ImportWizardState } from './importWizardMachine';
import { useElapsed } from './useElapsed';

export interface ImportProgressStepProps {
  source: ImportSourceKind;
  job: ImportWizardState['job'];
  startedAt: number;
  rowCount: number;
  onRunInBackground: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}

type StageState = 'done' | 'active' | 'pending';

const STAGE_KEYS = ['fetch', 'plan', 'write', 'finish'] as const;
const WRITE_STAGE = 2;

/** Mục đang làm theo `job.step` (design §2.2): 0..3; 4 = đã xong cả bốn; -1 = giá trị lạ (không mục nào đang làm). */
function activeStageIndex(step: string | undefined): number {
  switch (step) {
    case undefined:
    case 'connecting':
    case 'querying':
      return 0;
    case 'planning':
      return 1;
    case 'writing':
      return 2;
    case 'finalizing':
      return 3;
    case 'completed':
      return 4;
    default:
      return -1;
  }
}

function stageStateOf(index: number, active: number): StageState {
  if (active < 0) return 'pending';
  if (index < active) return 'done';
  return index === active ? 'active' : 'pending';
}

function readCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Số liệu chỉ dùng khi sự kiện mới nhất đúng là của bước hiện tại. */
function detailFor(job: ImportWizardState['job'], stage: 'planning' | 'writing') {
  return job?.step === stage && job.detail?.stage === stage ? job.detail : undefined;
}

function ecusStatusLine(job: ImportWizardState['job']): string {
  const { ecus } = IMPORT_COPY.progress;
  switch (job?.step) {
    case undefined:
    case 'connecting':
      return ecus.preparing;
    case 'querying':
      return ecus.querying;
    case 'planning': {
      const fetched = readCount(detailFor(job, 'planning')?.fetched);
      return fetched === null ? ecus.planning : formatCopy(ecus.planningCount, { count: formatCount(fetched) });
    }
    case 'writing': {
      const detail = detailFor(job, 'writing');
      const written = readCount(detail?.written);
      const total = readCount(detail?.total);
      return written === null || total === null
        ? ecus.writing
        : formatCopy(ecus.writingCount, { written: formatCount(written), total: formatCount(total) });
    }
    case 'finalizing':
      return ecus.finalizing;
    default:
      return IMPORT_COPY.progress.running;
  }
}

function readProgress(job: ImportWizardState['job']): number | null {
  const p = job?.progress;
  return typeof p === 'number' && Number.isFinite(p) && p >= 0 && p <= 1 ? p : null;
}

const STAGE_TONE: Record<StageState, string> = {
  done: 'text-ds-text-secondary',
  active: 'font-semibold text-ds-text-primary',
  pending: 'text-ds-text-muted',
};

function StageList({ job }: { job: ImportWizardState['job'] }) {
  const { progress } = IMPORT_COPY;
  const active = activeStageIndex(job?.step);
  const writing = detailFor(job, 'writing');
  const written = readCount(writing?.written);
  const total = readCount(writing?.total);

  return (
    <ol className="space-y-1.5">
      {STAGE_KEYS.map((key, index) => {
        const state = stageStateOf(index, active);
        const Icon = state === 'done' ? Check : state === 'active' ? LoaderCircle : Circle;
        const showCount = state === 'active' && index === WRITE_STAGE && written !== null && total !== null;
        return (
          <li
            key={key}
            aria-current={state === 'active' ? 'step' : undefined}
            className={cn('flex items-center gap-2 text-sm', STAGE_TONE[state])}
          >
            <Icon
              className={state === 'active' ? 'size-4 shrink-0 motion-safe:animate-spin' : 'size-4 shrink-0'}
              aria-hidden="true"
            />
            <span>{progress.stages[key]}</span>
            {showCount ? (
              <span className="tabular-nums text-ds-text-secondary">
                {formatCopy(progress.ecus.stageCount, { written: formatCount(written), total: formatCount(total) })}
              </span>
            ) : null}
            <span className="sr-only">{progress.stageState[state]}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function ImportProgressStep({
  source,
  job,
  startedAt,
  rowCount,
  onRunInBackground,
  headingRef,
}: ImportProgressStepProps) {
  const { progress } = IMPORT_COPY;
  const elapsed = useElapsed(startedAt);
  const ratio = readProgress(job);
  const label = source === 'file' ? formatCopy(progress.file.writing, { count: formatCount(rowCount) }) : ecusStatusLine(job);
  const percent = ratio === null ? null : Math.round(ratio * 100);

  return (
    <section className="space-y-4" aria-labelledby="import-progress-heading">
      <h2 id="import-progress-heading" ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-ds-text-primary">
        {progress.title}
      </h2>
      <div className="space-y-3 rounded-md border border-ds-border-subtle bg-ds-surface-card p-4">
        <p className="flex items-center gap-2 text-sm text-ds-text-primary">
          <LoaderCircle className="size-4 shrink-0 text-ds-accent-strong motion-safe:animate-spin" aria-hidden="true" />
          <span>{label}</span>
        </p>
        <div
          role="progressbar"
          aria-label={progress.title}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
          aria-valuetext={percent === null ? progress.indeterminate : `${percent}%`}
          className="h-2 w-full overflow-hidden rounded-full bg-ds-surface-muted"
        >
          <div
            className={`h-full rounded-full bg-ds-accent ${percent === null ? 'w-1/3 motion-safe:animate-pulse' : ''}`}
            style={percent === null ? undefined : { width: `${percent}%` }}
          />
        </div>
        {source === 'ecus' ? <StageList job={job} /> : null}
        {source === 'ecus' && job?.fromSnapshot === true ? (
          <p className="text-sm text-ds-text-secondary">{progress.ecus.fromSnapshot}</p>
        ) : null}
        <p className="text-xs tabular-nums text-ds-text-secondary">
          {formatCopy(progress.elapsed, { time: formatDuration(elapsed) })}
          {percent === null ? null : ` · ${percent}%`}
        </p>
        {source === 'file' ? (
          <p className="text-sm text-ds-text-secondary">{progress.file.keepOpen}</p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-ds-text-secondary">{progress.backgroundHint}</p>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onRunInBackground}>
              <MoveRight className="size-4" aria-hidden="true" />
              {progress.background}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
