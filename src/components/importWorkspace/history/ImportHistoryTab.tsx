import { useId, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { EmptyState } from '@/components/designSystem/primitives';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ImportWorkspaceAccess } from '../importWorkspaceAccess';
import { createImportWorkspaceApi } from '../importWorkspaceApi';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { ImportJob } from '../importWorkspaceTypes';
import { ImportUpdatesDialog } from '../ImportUpdatesDialog';
import { ImportHistoryTable } from './ImportHistoryTable';
import { ImportPending } from '../importWizard/ImportPending';
import { readHistoryFilters, useImportHistory } from './useImportHistory';
import type { HistoryFilters } from './useImportHistory';

export interface ImportHistoryTabProps {
  access: ImportWorkspaceAccess;
  onStartImport: () => void;
  /** Cho phép tiêm api (test); mặc định tạo từ fetchWithAuth. */
  api?: ImportWorkspaceApi;
}

const SOURCE_OPTIONS: HistoryFilters['source'][] = ['all', 'file', 'ecus'];
const STATUS_OPTIONS: HistoryFilters['status'][] = ['all', 'running', 'completed', 'failed'];

const pad2 = (n: number) => String(n).padStart(2, '0');
const formatClock = (ms: number) => {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

export function ImportHistoryTab({ access, onStartImport, api }: ImportHistoryTabProps) {
  const { history } = IMPORT_COPY;
  const uid = useId();
  const resolvedApi = useMemo(() => api ?? createImportWorkspaceApi(), [api]);
  const [filters, setFilters] = useState<HistoryFilters>(() => readHistoryFilters(window.location.search));
  const { jobs, scope, loading, error, lastLoadedAt, reload } = useImportHistory(resolvedApi, filters);
  const [updatesJob, setUpdatesJob] = useState<ImportJob | null>(null);

  const filtered = filters.source !== 'all' || filters.status !== 'all';
  const canStartImport = access.visibleTabs.includes('import');
  const sourceLabel = (v: HistoryFilters['source']) => (v === 'all' ? history.filters.all : history.source[v]);
  const statusLabel = (v: HistoryFilters['status']) => (v === 'all' ? history.filters.all : history.status[v]);

  return (
    <section aria-labelledby={`${uid}-title`} aria-busy={loading} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${uid}-title`} className="text-lg font-semibold text-ds-text-primary">{history.title}</h2>
        <div className="flex items-center gap-3">
          {lastLoadedAt !== null ? (
            <span className="text-sm text-ds-text-secondary">
              {formatCopy(history.lastLoaded, { time: formatClock(lastLoadedAt) })}
            </span>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={reload} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" />
            {history.refresh}
          </Button>
        </div>
      </div>

      {canStartImport && <ImportPending api={resolvedApi} />}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Label className="text-sm" htmlFor={`${uid}-source`}>{history.filters.source}</Label>
          <Select value={filters.source} onValueChange={(v) => setFilters((f) => ({ ...f, source: v as HistoryFilters['source'] }))}>
            <SelectTrigger id={`${uid}-source`} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCE_OPTIONS.map((v) => (
                <SelectItem key={v} value={v}>{sourceLabel(v)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm" htmlFor={`${uid}-status`}>{history.filters.status}</Label>
          <Select value={filters.status} onValueChange={(v) => setFilters((f) => ({ ...f, status: v as HistoryFilters['status'] }))}>
            <SelectTrigger id={`${uid}-status`} className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((v) => (
                <SelectItem key={v} value={v}>{statusLabel(v)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {scope === 'own' ? <p className="text-sm text-ds-text-secondary">{history.scopeOwn}</p> : null}
      </div>

      {error ? (
        <div role="alert" className="rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive">
          {formatCopy(history.loadError, { message: error.message })}
        </div>
      ) : null}

      {jobs.length > 0 ? (
        <ImportHistoryTable jobs={jobs} onShowUpdates={setUpdatesJob} />
      ) : loading || error ? null : filtered ? (
        <p className="py-6 text-center text-sm text-ds-text-secondary">{history.filterEmpty}</p>
      ) : (
        <EmptyState
          title={history.empty.title}
          description={history.empty.description}
          actions={
            canStartImport
              ? [{ label: history.empty.action, variant: 'primary', onClick: onStartImport }]
              : undefined
          }
        />
      )}

      <ImportUpdatesDialog
        open={updatesJob !== null}
        onOpenChange={(open) => {
          if (!open) setUpdatesJob(null);
        }}
        jobId={updatesJob?.id ?? null}
        source={updatesJob?.source ?? 'file'}
        updatedCount={updatesJob?.result?.updated ?? 0}
        api={resolvedApi}
      />
    </section>
  );
}

export default ImportHistoryTab;
