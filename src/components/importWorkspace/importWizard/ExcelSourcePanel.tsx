import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { Download, FileSpreadsheet, LoaderCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  ACCEPTED_IMPORT_EXTENSIONS,
  MAX_IMPORT_FILE_SIZE_BYTES,
  MAX_IMPORT_ROWS,
} from '@/components/dataImporter/dataImporterConfig';
import { detectDateOrder } from '@/lib/importer.js';
import { cn } from '@/lib/utils';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { useImportAnnouncer } from '../ImportLiveRegion';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatBytes, formatCopy, formatCount } from '../importWorkspaceFormat';
import type { ImportUiError, ImportWizardState, WizardStatus } from './importWizardMachine';

export interface ExcelSourcePanelProps {
  file: ImportWizardState['file'];
  status: WizardStatus;
  error: ImportUiError | null;
  onFileChosen: (file: File) => void;
  onClear: () => void;
  onDownloadTemplate: () => void;
}

const FILE_INPUT_ID = 'import-file-input';

function isCoarsePointer(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse)').matches
    : false;
}

/** Vùng chọn file Excel: một nút chọn file, kéo-thả, thẻ thông tin file và tải file mẫu. */
export function ExcelSourcePanel({ file, status, error, onFileChosen, onClear, onDownloadTemplate }: ExcelSourcePanelProps) {
  const copy = IMPORT_COPY.source.file;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { announce } = useImportAnnouncer();
  const parsing = status === 'parsing';
  const parseError = error?.stage === 'parse' ? error : null;
  const monthFirst = useMemo(() => (file?.sheetRows?.length ? detectDateOrder(file.sheetRows) === 'mdy' : false), [file]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    if (chosen) onFileChosen(chosen);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (parsing) return;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length === 0) return;
    if (files.length > 1) announce(formatCopy(copy.multipleDropped, { fileName: files[0].name }));
    onFileChosen(files[0]);
  };

  return (
    <div className="space-y-3">
      {parsing ? (
        <p role="status" className="flex items-center gap-2 rounded-md border border-ds-border-subtle p-4 text-sm text-ds-text-secondary">
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          {formatCopy(copy.parsing, { fileName: file?.fileName ?? '' })}
        </p>
      ) : (
        <div
          data-testid="import-dropzone"
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'flex flex-col items-center gap-2 rounded-md border-2 border-dashed p-6 text-center',
            dragging ? 'border-ds-accent-strong bg-ds-accent-soft' : 'border-ds-border-subtle bg-ds-surface-card',
          )}
        >
          <FileSpreadsheet className="size-6 text-ds-text-muted" aria-hidden="true" />
          <label htmlFor={FILE_INPUT_ID} className="text-sm text-ds-text-secondary">
            {isCoarsePointer() ? copy.dropzoneTouch : copy.dropzone}
          </label>
          <input
            ref={inputRef}
            id={FILE_INPUT_ID}
            type="file"
            className="sr-only"
            tabIndex={-1}
            accept={ACCEPTED_IMPORT_EXTENSIONS.join(',')}
            onChange={handleChange}
          />
          <Button type="button" variant="outline" className="h-11 cursor-pointer sm:h-9" onClick={() => inputRef.current?.click()}>
            {copy.choose}
          </Button>
          <p className="text-xs text-ds-text-muted">
            {formatCopy(copy.hint, {
              maxMb: MAX_IMPORT_FILE_SIZE_BYTES / (1024 * 1024),
              maxRows: formatCount(MAX_IMPORT_ROWS),
            })}
          </p>
        </div>
      )}

      {parseError ? <ImportErrorSummary tone="destructive" title={parseError.message} items={[]} /> : null}

      {file && !parsing ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-ds-border-subtle bg-ds-surface-card p-3 text-sm">
          <p className="min-w-0 break-words text-ds-text-primary">
            {formatCopy(copy.summary, {
              fileName: file.fileName,
              size: formatBytes(file.fileSize),
              sheetName: file.sheetName,
              rows: file.rows.length,
            })}
          </p>
          <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 cursor-pointer sm:size-9" onClick={onClear} aria-label={copy.clear}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      ) : null}
      {file && !parsing && monthFirst ? <p role="status" className="text-sm text-ds-warning-text">{copy.monthFirstWarning}</p> : null}

      <Button type="button" variant="link" className="h-auto cursor-pointer p-0" onClick={onDownloadTemplate}>
        <Download className="size-4" aria-hidden="true" />
        {copy.template}
      </Button>
    </div>
  );
}
