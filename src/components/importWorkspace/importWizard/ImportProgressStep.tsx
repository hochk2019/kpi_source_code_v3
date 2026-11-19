import { useEffect, useState } from 'react';
import type { Ref } from 'react';
import { LoaderCircle, MoveRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatCount, formatDuration } from '../importWorkspaceFormat';
import type { ImportSourceKind, ImportWizardState } from './importWizardMachine';

export interface ImportProgressStepProps {
  source: ImportSourceKind;
  job: ImportWizardState['job'];
  startedAt: number;
  rowCount: number;
  onRunInBackground: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}

/** Số ms đã trôi qua kể từ `startedAt`; interval 1s chỉ tạo lại khi `startedAt` đổi (RV-24). */
export function useElapsed(startedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  return Math.max(0, now - startedAt);
}

const KNOWN_STEPS = ['connecting', 'querying', 'processing', 'completed'] as const;
type KnownStep = (typeof KNOWN_STEPS)[number];

function stepLabel(step: string | undefined): string {
  const steps = IMPORT_COPY.progress.steps;
  return step && (KNOWN_STEPS as readonly string[]).includes(step)
    ? steps[step as KnownStep]
    : IMPORT_COPY.progress.running;
}

function readProgress(job: ImportWizardState['job']): number | null {
  const p = job?.progress;
  return typeof p === 'number' && Number.isFinite(p) && p >= 0 && p <= 1 ? p : null;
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
  const label = source === 'file' ? formatCopy(progress.file.writing, { count: formatCount(rowCount) }) : stepLabel(job?.step);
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
