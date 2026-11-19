import type { Dispatch, ReactNode, Ref } from 'react';
import { Database, FileSpreadsheet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import type { ImportWorkspaceAccess } from '../importWorkspaceAccess';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { ExcelSourcePanel } from './ExcelSourcePanel';
import type { ExcelSourcePanelProps } from './ExcelSourcePanel';
import type { ImportSourceKind, ImportWizardEvent, ImportWizardState } from './importWizardMachine';

export interface ImportSourceStepProps {
  state: ImportWizardState;
  dispatch: Dispatch<ImportWizardEvent>;
  access: ImportWorkspaceAccess;
  headingRef: Ref<HTMLHeadingElement>;
  /** Props của panel Excel (ImportWizard cấp handler parse/clear/tải mẫu). */
  excel: Pick<ExcelSourcePanelProps, 'onFileChosen' | 'onClear' | 'onDownloadTemplate'>;
  /** Panel ECUS do ImportWizard dựng (cần trạng thái kết nối); tránh phụ thuộc cứng vào task 7.11. */
  ecusPanel?: ReactNode;
}

interface SourceCard {
  kind: ImportSourceKind;
  Icon: LucideIcon;
  label: string;
  description: string;
}

/** Bước 1 của wizard: chọn nguồn (file/ECUS) và hiển thị panel tương ứng. */
export function ImportSourceStep({ state, dispatch, access, headingRef, excel, ecusPanel }: ImportSourceStepProps) {
  const copy = IMPORT_COPY.source;
  const cards: SourceCard[] = [];
  if (access.canUploadFile) {
    cards.push({ kind: 'file', Icon: FileSpreadsheet, label: copy.file.label, description: copy.file.description });
  }
  if (access.canSyncEcus) {
    cards.push({ kind: 'ecus', Icon: Database, label: copy.ecus.label, description: copy.ecus.description });
  }
  const source: ImportSourceKind | null = cards.length === 1 ? cards[0].kind : state.source;

  return (
    <section className="space-y-4">
      <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-ds-text-primary focus-visible:outline-none">
        {copy.title}
      </h2>

      {cards.length > 1 ? (
        <RadioGroup
          aria-label={copy.title}
          value={state.source ?? ''}
          onValueChange={(value) => dispatch({ type: 'SELECT_SOURCE', source: value as ImportSourceKind })}
          className="grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {cards.map(({ kind, Icon, label, description }) => {
            const id = `import-source-${kind}`;
            return (
              <label
                key={kind}
                htmlFor={id}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-md border p-4',
                  state.source === kind
                    ? 'border-ds-accent-strong bg-ds-accent-soft'
                    : 'border-ds-border-subtle bg-ds-surface-card hover:bg-ds-surface-muted',
                )}
              >
                <RadioGroupItem id={id} value={kind} className="mt-1" />
                <Icon className="mt-0.5 size-5 shrink-0 text-ds-text-secondary" aria-hidden="true" />
                <span className="space-y-1">
                  <span className="block text-sm font-medium text-ds-text-primary">{label}</span>
                  <span className="block text-sm text-ds-text-secondary">{description}</span>
                </span>
              </label>
            );
          })}
        </RadioGroup>
      ) : null}

      {source === 'file' ? (
        <ExcelSourcePanel file={state.file} status={state.status} error={state.error} {...excel} />
      ) : null}
      {source === 'ecus' ? ecusPanel : null}
    </section>
  );
}
