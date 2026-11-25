import { CircleX, FileDown, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toast } from '@/shared/toast';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { buildIssuesCsv, formatCopy } from '../importWorkspaceFormat';
import type { ImportPreviewIssue } from '../importWorkspaceTypes';

export interface ImportIssuesListProps {
  issues: ImportPreviewIssue[];
  /** Số dòng của mục: `summary.invalid` (lỗi) hoặc `summary.warnings` (cảnh báo). */
  invalidCount: number;
  truncated: boolean;
  fileName?: string;
  /** Mặc định `error`. Cảnh báo không chặn nhập nên không dùng `role="alert"`. */
  severity?: 'error' | 'warning';
}

const MAX_LISTED = 5;
const pad2 = (n: number): string => String(n).padStart(2, '0');
/** Issue thiếu `severity` (job cũ) coi là lỗi dòng. */
const severityOf = (issue: ImportPreviewIssue) => issue.severity ?? 'error';

const TONE_CLASSES = {
  error: 'bg-ds-destructive-soft text-ds-destructive border-ds-destructive/30',
  warning: 'bg-ds-warning-soft text-ds-warning-text border-ds-warning/40',
} as const;

/** `<prefix>-yyyyMMdd-HHmm.csv` theo giờ địa phương; mặc định `loi-nhap`. */
export function buildIssuesFileName(now: Date = new Date(), prefix = 'loi-nhap'): string {
  const date = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  return `${prefix}-${date}-${pad2(now.getHours())}${pad2(now.getMinutes())}.csv`;
}

function downloadCsv(issues: ImportPreviewIssue[], prefix: string, toastMessage: string): void {
  const blob = new Blob([buildIssuesCsv(issues)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildIssuesFileName(new Date(), prefix);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast.success(toastMessage, { prefix: false });
}

export function ImportIssuesList({ issues, invalidCount, truncated, severity = 'error' }: ImportIssuesListProps) {
  if (invalidCount <= 0) return null;
  const { review } = IMPORT_COPY;
  const isWarning = severity === 'warning';
  const own = issues.filter((issue) => severityOf(issue) === severity);
  const listed = own.slice(0, MAX_LISTED);
  const items = listed.map((issue) => formatCopy(review.issueItem, { row: issue.rowNumber ?? '—', message: issue.message }));
  if (truncated || own.length > MAX_LISTED) {
    items.push(formatCopy(isWarning ? review.warningsTruncated : review.issuesTruncated, { shown: listed.length }));
  }
  const titleId = `import-issues-${severity}-title`;
  const Icon = isWarning ? TriangleAlert : CircleX;
  const prefix = isWarning ? 'canh-bao-nhap' : 'loi-nhap';
  const toastMessage = isWarning ? IMPORT_COPY.toast.warningsDownloaded : IMPORT_COPY.toast.issuesDownloaded;
  return (
    <section
      role={isWarning ? undefined : 'alert'}
      aria-labelledby={titleId}
      className={cn('rounded-md border p-3 text-sm', TONE_CLASSES[severity])}
    >
      <h3 id={titleId} className="flex items-center gap-2 font-medium">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span>{formatCopy(isWarning ? review.warningsTitle : review.issuesTitle, { count: invalidCount })}</span>
      </h3>
      {items.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-6">
          {items.map((message, index) => <li key={`${index}-${message}`}>{message}</li>)}
        </ul>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => downloadCsv(own, prefix, toastMessage)}>
          <FileDown className="size-4" aria-hidden="true" />
          {isWarning ? review.downloadWarnings : review.downloadIssues}
        </Button>
      </div>
    </section>
  );
}
