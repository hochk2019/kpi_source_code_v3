import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';

export interface ImportWizardStepperProps {
  currentStep: 1 | 2 | 3 | 4;
}

const STEP_KEYS = ['source', 'review', 'confirm', 'result'] as const;
const TOTAL_STEPS = STEP_KEYS.length;

/** Thanh tiến trình 4 bước của wizard; chỉ hiển thị, không bấm được. */
export function ImportWizardStepper({ currentStep }: ImportWizardStepperProps) {
  const copy = IMPORT_COPY.wizard;
  const currentLabel = copy.steps[STEP_KEYS[currentStep - 1]];

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-ds-text-primary">
        {formatCopy(copy.stepCounter, { current: currentStep, total: TOTAL_STEPS, label: currentLabel })}
      </p>
      <ol aria-label={copy.stepperAriaLabel} className="hidden items-center gap-3 sm:flex">
        {STEP_KEYS.map((key, index) => {
          const step = index + 1;
          const isCurrent = step === currentStep;
          const isDone = step < currentStep;
          return (
            <li
              key={key}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2 text-sm',
                isCurrent && 'font-medium text-ds-text-primary',
                isDone && 'text-ds-text-secondary',
                !isCurrent && !isDone && 'text-ds-text-muted',
              )}
            >
              <span
                className={cn(
                  'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium',
                  isCurrent
                    ? 'border-transparent bg-ds-accent-strong text-ds-text-inverse'
                    : 'border-ds-border-subtle bg-ds-surface-card',
                )}
              >
                {isDone ? <Check className="size-3.5" aria-hidden="true" /> : step}
              </span>
              <span>{copy.steps[key]}</span>
            </li>
          );
        })}
      </ol>
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={TOTAL_STEPS}
        aria-valuenow={currentStep}
        aria-valuetext={formatCopy(copy.stepCounter, { current: currentStep, total: TOTAL_STEPS, label: currentLabel })}
        aria-label={copy.stepperAriaLabel}
        className="h-1.5 w-full overflow-hidden rounded-full bg-ds-surface-muted sm:hidden"
      >
        <div className="h-full bg-ds-accent" style={{ width: `${currentStep * 25}%` }} />
      </div>
    </div>
  );
}
