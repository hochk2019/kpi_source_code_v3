import { FileDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/shared/toast';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { buildIssuesCsv, formatCopy } from '../importWorkspaceFormat';
import type { ImportPreviewIssue } from '../importWorkspaceTypes';

export interface ImportIssuesListProps {
  issues: ImportPreviewIssue[];
  invalidCount: number;
  truncated: boolean;
  fileName?: string;
}

const MAX_LISTED = 5;
const pad2 = (n: number): string => String(n).padStart(2, '0');

/** `loi-nhap-yyyyMMdd-HHmm.csv` theo giờ địa phương. */
export function buildIssuesFileName(now: Date = new Date()): string {
  const date = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`;
  return `loi-nhap-${date}-${pad2(now.getHours())}${pad2(now.getMinutes())}.csv`;
}

function downloadCsv(issues: ImportPreviewIssue[]): void {
  const blob = new Blob([buildIssuesCsv(issues)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildIssuesFileName();
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast.success(IMPORT_COPY.toast.issuesDownloaded, { prefix: false });
}

export function ImportIssuesList({ issues, invalidCount, truncated }: ImportIssuesListProps) {
  if (invalidCount <= 0) return null;
  const { review } = IMPORT_COPY;
  const listed = issues.slice(0, MAX_LISTED);
  const items = listed.map((issue) => ({
    message: formatCopy(review.issueItem, { row: issue.rowNumber ?? '—', message: issue.message }),
  }));
  if (truncated || issues.length > MAX_LISTED) {
    items.push({ message: formatCopy(review.issuesTruncated, { shown: listed.length }) });
  }
  return (
    <ImportErrorSummary
      tone="warning"
      title={formatCopy(review.issuesTitle, { count: invalidCount })}
      items={items}
      actions={
        <Button type="button" variant="outline" size="sm" onClick={() => downloadCsv(issues)}>
          <FileDown className="size-4" aria-hidden="true" />
          {review.downloadIssues}
        </Button>
      }
    />
  );
}
