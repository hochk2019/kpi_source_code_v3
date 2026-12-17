import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDisplayDate } from '../../../../packages/domain/src/format.js';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { createImportWorkspaceApi } from '../importWorkspaceApi';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatCount } from '../importWorkspaceFormat';
import type { CoCodeCatalog, CoCodeConfig } from '../importWorkspaceTypes';
import {
  buildCoCodeRows,
  buildCoCodeSavePayload,
  computeEnabledLineCount,
  isCoCodeEnabled,
  isCoCodeToggleDisabled,
  resolveCoCodeMode,
  toggleCoCodeDraft,
} from './coCodeUtils';
import { useSettingsForm } from './useSettingsForm';

const COPY = IMPORT_COPY.settings;
const CATALOG_MONTHS = 12;

export interface CoCodeConfigFormProps {
  api?: Pick<ImportWorkspaceApi, 'readCoCodes' | 'saveCoCodes' | 'readCoCodeCatalog'>;
  onDirtyChange?: (dirty: boolean) => void;
}

export function CoCodeConfigForm({ api, onDirtyChange }: CoCodeConfigFormProps) {
  const resolvedApi = useMemo(() => api ?? createImportWorkspaceApi(), [api]);
  const initialRef = useRef<CoCodeConfig | null>(null);
  const { initial, draft, setDraft, dirty, loading, saving, error, submit, reset } =
    useSettingsForm<CoCodeConfig>(
      () => resolvedApi.readCoCodes(),
      (value) => {
        const base = initialRef.current ?? value;
        const mode = resolveCoCodeMode(base);
        return resolvedApi.saveCoCodes(buildCoCodeSavePayload(value, mode, base.blacklist));
      },
    );
  initialRef.current = initial;

  const [catalog, setCatalog] = useState<CoCodeCatalog | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const catalogSeqRef = useRef(0);

  const loadCatalog = useCallback(
    async (refresh: boolean) => {
      const seq = ++catalogSeqRef.current;
      if (typeof resolvedApi.readCoCodeCatalog !== 'function') {
        setCatalogLoading(false);
        setCatalogError(IMPORT_COPY.errors.unavailable);
        return;
      }
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const data = await resolvedApi.readCoCodeCatalog(
          refresh ? { months: CATALOG_MONTHS, refresh: true } : { months: CATALOG_MONTHS },
        );
        if (seq !== catalogSeqRef.current) return;
        setCatalog(data);
      } catch (err) {
        if (seq !== catalogSeqRef.current) return;
        const message = err instanceof Error && err.message.trim() ? err.message.trim() : IMPORT_COPY.errors.unknown;
        setCatalogError(message);
      } finally {
        if (seq === catalogSeqRef.current) setCatalogLoading(false);
      }
    },
    [resolvedApi],
  );

  useEffect(() => {
    void loadCatalog(false);
    return () => {
      catalogSeqRef.current += 1;
    };
  }, [loadCatalog]);

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  if (loading) {
    return (
      <p
        role="status"
        aria-busy="true"
        aria-label={COPY.sections.coCodes}
        className="flex items-center gap-2 text-sm text-ds-text-muted"
      >
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
        {COPY.loading}
      </p>
    );
  }

  if (!draft) {
    return (
      <ImportErrorSummary
        tone="destructive"
        title={formatCopy(COPY.loadError, { message: error?.message ?? '' })}
        items={[]}
      />
    );
  }

  const baseConfig = initial ?? draft;
  const mode = resolveCoCodeMode(baseConfig);
  const rows = buildCoCodeRows(catalog, baseConfig, mode);
  const enabledLineCount = computeEnabledLineCount(catalog, mode, draft);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await submit();
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label={COPY.sections.coCodes}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ds-text-secondary">
          {COPY.coCodes.description}
          {catalog
            ? ` ${formatCopy(COPY.coCodes.catalogRange, {
                months: CATALOG_MONTHS,
                from: formatDisplayDate(catalog.range.from),
                to: formatDisplayDate(catalog.range.to),
              })}`
            : ''}
        </p>
        <Button
          type="button"
          variant="outline"
          className="h-11 shrink-0 sm:h-9"
          disabled={catalogLoading}
          onClick={() => void loadCatalog(true)}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          {COPY.coCodes.reload}
        </Button>
      </div>

      <p className="text-sm text-ds-text-secondary">
        {mode === 'whitelist' ? COPY.coCodes.modeWhitelist : COPY.coCodes.modeBlacklist}
      </p>

      {catalogLoading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-ds-text-muted">
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          {COPY.coCodes.loadingCatalog}
        </p>
      ) : null}

      {!catalogLoading && catalogError ? (
        <ImportErrorSummary
          tone="warning"
          title={formatCopy(COPY.coCodes.catalogError, { message: catalogError })}
          items={[]}
        />
      ) : null}

      {error ? (
        <ImportErrorSummary tone="destructive" title={error.message} items={[]} autoFocus />
      ) : null}

      <div className="overflow-x-auto rounded-md border border-ds-border-subtle">
        <Table>
          <caption className="sr-only">{COPY.coCodes.tableCaption}</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{COPY.coCodes.columns.code}</TableHead>
              <TableHead scope="col" className="text-right">{COPY.coCodes.columns.lineCount}</TableHead>
              <TableHead scope="col" className="text-right">{COPY.coCodes.columns.declarationCount}</TableHead>
              <TableHead scope="col" className="text-right">{COPY.coCodes.columns.isCo}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const checked = isCoCodeEnabled(row.code, mode, draft);
              const disabled = isCoCodeToggleDisabled(row.code, mode);
              const notSeenNote =
                catalog && !row.inCatalog
                  ? formatCopy(COPY.coCodes.notSeenInMonths, { months: CATALOG_MONTHS })
                  : null;
              const onlyBNote =
                mode === 'blacklist' && !row.code.startsWith('B')
                  ? COPY.coCodes.blacklistOnlyB
                  : null;
              return (
                <TableRow key={row.code}>
                  <TableCell className="whitespace-normal">
                    <span className="font-mono font-medium text-ds-text-primary">{row.code}</span>
                    {notSeenNote ? (
                      <span className="block text-xs text-ds-text-muted">{notSeenNote}</span>
                    ) : null}
                    {onlyBNote ? (
                      <span className="block text-xs text-ds-text-muted">{onlyBNote}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.lineCount === null ? '—' : formatCount(row.lineCount)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.declarationCount === null ? '—' : formatCount(row.declarationCount)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Switch
                      className=""
                      checked={checked}
                      disabled={disabled}
                      onCheckedChange={(next: boolean) =>
                        setDraft((prev) => toggleCoCodeDraft(prev, row.code, next, mode))
                      }
                      aria-label={formatCopy(COPY.coCodes.switchAriaLabel, { code: row.code })}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow>
              <TableCell className="whitespace-normal text-ds-text-secondary">
                {COPY.coCodes.noCodeLabel}
              </TableCell>
              <TableCell className="text-right tabular-nums text-ds-text-secondary">
                {catalog ? formatCount(catalog.noCodeLineCount) : '—'}
              </TableCell>
              <TableCell className="text-right tabular-nums text-ds-text-muted">—</TableCell>
              <TableCell className="text-right text-ds-text-muted">{COPY.coCodes.notCounted}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {catalog ? (
        <p role="status" className="text-sm font-medium text-ds-text-primary tabular-nums">
          {formatCopy(COPY.coCodes.summaryLine, {
            on: enabledLineCount,
            total: catalog.totalLineCount,
          })}
        </p>
      ) : null}

      <p className="text-sm text-ds-text-muted">{COPY.coCodes.hint}</p>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" className="h-11 sm:h-9" disabled={!dirty || saving}>
          {saving ? COPY.saving : COPY.save}
        </Button>
        <Button type="button" variant="outline" className="h-11 sm:h-9" disabled={!dirty || saving} onClick={reset}>
          {COPY.reset}
        </Button>
        {dirty ? <span className="text-sm text-ds-text-muted">{COPY.unsaved}</span> : null}
      </div>
    </form>
  );
}
