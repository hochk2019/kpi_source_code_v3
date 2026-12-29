import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CirclePlus, Lock, Minus, RefreshCw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Pagination, PaginationContent, PaginationItem } from '@/components/ui/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDisplayDate } from '../../../../packages/domain/src/format.js';
import { ImportStatusBadge } from '../ImportStatusBadge';
import type { ImportBadgeTone } from '../ImportStatusBadge';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { ImportPreviewRow, ImportRowAction } from '../importWorkspaceTypes';
import type { ReviewFilter } from './importWizardMachine';

export interface ImportPreviewTableProps {
  rows: ImportPreviewRow[];
  filter: ReviewFilter;
  pageSize?: number;
}

const ACTION_BADGE: Record<ImportRowAction, { tone: ImportBadgeTone; icon: LucideIcon }> = {
  insert: { tone: 'success', icon: CirclePlus },
  update: { tone: 'info', icon: RefreshCw },
  unchanged: { tone: 'neutral', icon: Minus },
  locked: { tone: 'warning', icon: Lock },
};

const MAX_FIELDS = 3;

function describeChangedFields(fields: string[], action: ImportRowAction): string {
  if (action === 'insert') return IMPORT_COPY.fieldLabels.newRecord;
  if (fields.length === 0) return '—';
  const labels = IMPORT_COPY.fieldLabels as Record<string, string>;
  // Nhiều key server cùng nhãn (vd. so_tk/declaration_no): gộp để không lặp "Số GP, Số GP".
  const unique = [...new Set(fields.map((f) => labels[f] ?? labels.other))];
  const shown = unique.slice(0, MAX_FIELDS);
  const extra = unique.length - MAX_FIELDS;
  if (extra > 0) shown.push(formatCopy(IMPORT_COPY.fieldLabels.more, { count: extra }));
  return shown.join(', ');
}

export function ImportPreviewTable({ rows, filter, pageSize = 50 }: ImportPreviewTableProps) {
  const { review } = IMPORT_COPY;
  const [requestedPage, setRequestedPage] = useState(1);
  const filtered = useMemo(
    () => (filter === 'all' ? rows : rows.filter((row) => row.action === filter)),
    [rows, filter],
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);

  if (filtered.length === 0) {
    return <p className="rounded-md border border-ds-border-subtle p-4 text-sm text-ds-text-secondary">{review.filterEmpty}</p>;
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-md border border-ds-border-subtle">
        <Table>
          <caption className="sr-only">{review.tableCaption}</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{review.columns.status}</TableHead>
              <TableHead scope="col">{review.columns.soTk}</TableHead>
              <TableHead scope="col">{review.columns.nhanh}</TableHead>
              <TableHead scope="col">{review.columns.date}</TableHead>
              <TableHead scope="col">{review.columns.mst}</TableHead>
              <TableHead scope="col">{review.columns.company}</TableHead>
              <TableHead scope="col">{review.columns.payer}</TableHead>
              <TableHead scope="col" className="hidden xl:table-cell">{review.columns.type}</TableHead>
              <TableHead scope="col">{review.columns.changed}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((row, rowIndex) => {
              const badge = ACTION_BADGE[row.action];
              return (
                <TableRow key={`${row.key}#${rowIndex}`}>
                  <TableCell>
                    <ImportStatusBadge tone={badge.tone} icon={badge.icon} label={IMPORT_COPY.status[row.action]} />
                  </TableCell>
                  <TableCell className="font-mono">{row.so_tk_full || row.so_tk}</TableCell>
                  <TableCell>{row.nhanh || '—'}</TableCell>
                  <TableCell>{row.date ? formatDisplayDate(row.date) : '—'}</TableCell>
                  <TableCell className="font-mono">{row.mst || '—'}</TableCell>
                  <TableCell>{row.cong_ty || '—'}</TableCell>
                  <TableCell>
                    {row.payerState === 'pending' ? (
                      <span className="text-ds-warning-text">{review.payerPending}</span>
                    ) : row.payerState === 'direct' ? review.payerDirect : row.agency || '—'}
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">{row.loai_hinh || '—'}</TableCell>
                  <TableCell>{describeChangedFields(row.changedFields, row.action)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {totalPages > 1 ? (
        <Pagination aria-label={review.pagination.ariaLabel}>
          <PaginationContent>
            <PaginationItem>
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setRequestedPage(page - 1)}>
                <ChevronLeft className="size-4" aria-hidden="true" />
                {review.pagination.prev}
              </Button>
            </PaginationItem>
            <PaginationItem>
              <span className="px-2 text-sm text-ds-text-secondary" aria-live="polite">
                {formatCopy(review.pagination.status, { page, total: totalPages })}
              </span>
            </PaginationItem>
            <PaginationItem>
              <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setRequestedPage(page + 1)}>
                {review.pagination.next}
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  );
}
