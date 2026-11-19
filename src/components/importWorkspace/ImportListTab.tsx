import { useEffect, useRef } from 'react';
import { EmptyState } from '@/components/designSystem/primitives';
import { Button } from '@/components/ui/button';
import DataImporterColumnConfigDialog from '@/components/dataImporter/DataImporterColumnConfigDialog.jsx';
import DataImporterDeletedRowsDialog from '@/components/dataImporter/DataImporterDeletedRowsDialog.jsx';
import DataImporterDuplicateDiffDialog from '@/components/dataImporter/DataImporterDuplicateDiffDialog.jsx';
import DataImporterDuplicateReviewDialog from '@/components/dataImporter/DataImporterDuplicateReviewDialog.jsx';
import DataImporterListControlsPanel from '@/components/dataImporter/DataImporterListControlsPanel.jsx';
import DataImporterResultsPanel from '@/components/dataImporter/DataImporterResultsPanel.jsx';
import DataImporterSummaryCards from '@/components/dataImporter/DataImporterSummaryCards.jsx';
import DataImporterUpdatedRowsBanner from '@/components/dataImporter/DataImporterUpdatedRowsBanner.jsx';
import useDataImporterContainerProps from '@/components/dataImporter/useDataImporterContainerProps.js';
import { IMPORT_COPY } from './importWorkspaceCopy';

export interface ImportListTabProps {
  /** Chính props của ImportWorkspacePage, truyền vào useDataImporterContainerProps. */
  legacyProps: Record<string, unknown>;
  refreshToken: number;
  /** Tab `import` có trong visibleTabs hay không. */
  canOpenImport?: boolean;
  onOpenImport?: () => void;
}

type LoadSavedRows = (opts?: { bypassConfirm?: boolean }) => unknown;
type RefreshFn = () => unknown;

/**
 * Tab "Danh sách tờ khai": tái sử dụng các panel của DataImporter cũ.
 * Hàm tải lại dữ liệu đã lưu (`loadSavedRows`) và cờ `hasRows` do container trả trực tiếp.
 */
export default function ImportListTab({
  legacyProps,
  refreshToken,
  canOpenImport = false,
  onOpenImport,
}: ImportListTabProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const containerProps: any = useDataImporterContainerProps(legacyProps);
  const loadSavedRows: LoadSavedRows | undefined = containerProps?.loadSavedRows;
  const loadRef = useRef<LoadSavedRows | undefined>(loadSavedRows);
  loadRef.current = loadSavedRows;
  const alertsRef = useRef<RefreshFn | undefined>(containerProps?.fetchAlerts);
  alertsRef.current = containerProps?.fetchAlerts;
  const syncConfigRef = useRef<RefreshFn | undefined>(containerProps?.fetchSyncConfig);
  syncConfigRef.current = containerProps?.fetchSyncConfig;
  const modeRef = useRef<string | undefined>(containerProps?.mode);
  modeRef.current = containerProps?.mode;

  useEffect(() => {
    if (modeRef.current !== 'saved') loadRef.current?.({ bypassConfirm: true });
  }, []);

  const lastTokenRef = useRef(refreshToken);
  useEffect(() => {
    if (lastTokenRef.current === refreshToken) return;
    lastTokenRef.current = refreshToken;
    if (refreshToken > 0) {
      loadRef.current?.({ bypassConfirm: true });
      void alertsRef.current?.();
      void syncConfigRef.current?.();
    }
  }, [refreshToken]);

  const empty = containerProps?.mode === 'saved' && !containerProps?.hasRows;
  const emptyCopy = IMPORT_COPY.list.empty;

  return (
    <div ref={containerProps?.rootRef} className="space-y-3">
      {containerProps?.canViewSavedRows && containerProps?.onOpenDeletedList ? (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="deleted-list-trigger"
            onClick={() => containerProps.onOpenDeletedList()}
          >
            {IMPORT_COPY.list.deletedTrigger}
          </Button>
        </div>
      ) : null}
      <DataImporterDeletedRowsDialog {...containerProps?.deletedRowsDialogProps} />
      <DataImporterColumnConfigDialog {...containerProps?.columnConfigDialogProps} />
      <DataImporterDuplicateDiffDialog {...containerProps?.duplicateDiffDialogProps} />
      <DataImporterDuplicateReviewDialog {...containerProps?.duplicateReviewDialogProps} />
      {empty ? (
        <EmptyState
          title={emptyCopy.title}
          description={emptyCopy.description}
          actions={
            canOpenImport && onOpenImport
              ? [{ label: emptyCopy.action, variant: 'primary', onClick: onOpenImport }]
              : undefined
          }
        />
      ) : (
        <>
          <DataImporterSummaryCards {...containerProps?.summaryCardsProps} />
          <DataImporterUpdatedRowsBanner {...containerProps?.updatedRowsBannerProps} />
          <DataImporterListControlsPanel {...containerProps?.listControlsPanelProps} />
          <DataImporterResultsPanel {...containerProps?.resultsPanelProps} />
        </>
      )}
    </div>
  );
}
