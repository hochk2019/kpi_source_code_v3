import { useEffect, useRef } from 'react';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';

const STEP_LABELS = [
  IMPORT_COPY.wizard.steps.source,
  IMPORT_COPY.wizard.steps.review,
  IMPORT_COPY.wizard.steps.confirm,
  IMPORT_COPY.wizard.steps.result,
] as const;

/** Khi bước đổi: đưa focus vào h2 của bước mới và đọc thông báo bước (không chạy ở lần mount đầu). */
export function useWizardStepFocus(step: 1 | 2 | 3 | 4, announce: (message: string) => void) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  const announceRef = useRef(announce);
  announceRef.current = announce;

  useEffect(() => {
    if (previous.current === step) return;
    previous.current = step;
    headingRef.current?.focus();
    announceRef.current(
      formatCopy(IMPORT_COPY.wizard.stepAnnounce, { current: step, total: 4, label: STEP_LABELS[step - 1] }),
    );
  }, [step]);

  return headingRef;
}
