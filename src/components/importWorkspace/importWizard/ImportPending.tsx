import { useEffect, useId, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDisplayDate } from '../../../../packages/domain/src/format.js';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatCount } from '../importWorkspaceFormat';
import type { PendingDeclaration } from '../importWorkspaceTypes';

const { pending: copy, review: { columns, pagination } } = IMPORT_COPY;
const PAGE_SIZE = 25;

export function PendingRows({ rows }: { rows: PendingDeclaration[] }) {
  const [index, setIndex] = useState(0);
  const total = Math.ceil(rows.length / PAGE_SIZE);
  const page = Math.min(index, total - 1);
  if (!rows.length) return <p className="text-sm text-ds-text-secondary">{copy.empty}</p>;
  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <caption className="sr-only">{copy.title}</caption>
          <TableHeader>
            <TableRow>
              {[columns.soTk, columns.nhanh, columns.mst, columns.date, copy.source, columns.status, copy.reason].map((title) =>
                <TableHead scope="col" key={title}>{title}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row, i) => (
              <TableRow key={`${row.number}-${row.branch}-${row.source}-${i}`}>
                <TableCell className="font-mono">{row.number}</TableCell>
                <TableCell>{row.branch || '—'}</TableCell>
                <TableCell>{row.mst || '—'}</TableCell>
                <TableCell>{row.date ? formatDisplayDate(row.date) : '—'}</TableCell>
                <TableCell>{row.source === 'ecus' ? copy.ecus : formatCopy(copy.file, { row: row.rowNumber })}</TableCell>
                <TableCell className="font-medium text-ds-warning-text">{copy[row.reason]}</TableCell>
                <TableCell className="min-w-52 whitespace-normal">{row.message}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {total > 1 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" type="button" disabled={!page} onClick={() => setIndex(page - 1)}>{pagination.prev}</Button>
          <span aria-live="polite">{formatCopy(pagination.status, { page: page + 1, total })}</span>
          <Button variant="outline" type="button" disabled={page === total - 1} onClick={() => setIndex(page + 1)}>{pagination.next}</Button>
        </div>
      )}
    </>
  );
}

export function ImportPending({ api }: { api: Pick<ImportWorkspaceApi, 'listPending'> }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [rows, setRows] = useState<PendingDeclaration[] | null>(null);
  const [failed, setFailed] = useState(false);
  const Icon = open ? ChevronDown : ChevronRight;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    setRows(null);
    setFailed(false);
    api.listPending(signal).then((data) => {
      if (signal.aborted) return;
      if (Array.isArray(data.rows)) setRows(data.rows);
      else setFailed(true);
    }).catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [api, open, refresh]);

  return (
    <div className="min-w-0 space-y-2 border-t border-ds-border-subtle pt-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <Icon className="size-4" aria-hidden="true" />
          {copy.title}{open && rows ? ` (${formatCount(rows.length)})` : ''}
        </Button>
        {open && (
          <Button type="button" variant="outline" disabled={!rows && !failed} onClick={() => setRefresh(refresh + 1)}>
            <RefreshCw className="size-4" aria-hidden="true" />{copy.refresh}
          </Button>
        )}
      </div>
      <div id={id} hidden={!open} className="space-y-2">
        {open && <>
          <p role="status" className="text-ds-text-secondary">{failed ? copy.error : !rows ? copy.loading : rows.length ? copy.hint : copy.empty}</p>
          {rows && rows.length > 0 && <PendingRows rows={rows} />}
        </>}
      </div>
    </div>
  );
}
