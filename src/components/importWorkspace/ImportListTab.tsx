import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/designSystem/primitives';
import { Button } from '@/components/ui/button';
import DataImporterColumnConfigDialog from '@/components/dataImporter/DataImporterColumnConfigDialog.jsx';
import DataImporterDeletedRowsDialog from '@/components/dataImporter/DataImporterDeletedRowsDialog.jsx';
import DataImporterDuplicateDiffDialog from '@/components/dataImporter/DataImporterDuplicateDiffDialog.jsx';
import DataImporterDuplicateReviewDialog from '@/components/dataImporter/DataImporterDuplicateReviewDialog.jsx';
import DataImporterListControlsPanel from '@/components/dataImporter/DataImporterListControlsPanel.jsx';
import DataImporterResultsFooter from '@/components/dataImporter/DataImporterResultsFooter.jsx';
import DataImporterResultsPanel from '@/components/dataImporter/DataImporterResultsPanel.jsx';
import DataImporterSummaryCards from '@/components/dataImporter/DataImporterSummaryCards.jsx';
import DataImporterUpdatedRowsBanner from '@/components/dataImporter/DataImporterUpdatedRowsBanner.jsx';
import useDataImporterContainerProps from '@/components/dataImporter/useDataImporterContainerProps.js';
import { refreshDeclRowsFromServer } from '@/lib/store.js';
import { refreshSharedKeys } from '@/lib/storageClient.js';
import { IMPORT_COPY } from './importWorkspaceCopy';

export interface ImportListTabProps {
  /** Chính props của ImportWorkspacePage, truyền vào useDataImporterContainerProps. */
  legacyProps: Record<string, unknown>;
  refreshToken: number;
  /** Tab `import` có trong visibleTabs hay không. */
  canOpenImport?: boolean;
  onOpenImport?: () => void;
  /** Nạp `decl_rows_v1` từ máy chủ vào cache trước lần đọc đầu tiên. */
  refreshRows?: () => unknown;
}

type LoadSavedRows = (opts?: { bypassConfirm?: boolean; preserveFilters?: boolean }) => unknown;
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
  refreshRows = refreshDeclRowsFromServer,
}: ImportListTabProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const containerProps: any = useDataImporterContainerProps(legacyProps);
  const loadSavedRows: LoadSavedRows | undefined = containerProps?.loadSavedRows;
  const loadRef = useRef<LoadSavedRows | undefined>(loadSavedRows);
  loadRef.current = loadSavedRows;
  const modeRef = useRef<string | undefined>(containerProps?.mode);
  modeRef.current = containerProps?.mode;
  const alertsRef = useRef<RefreshFn | undefined>(containerProps?.fetchAlerts);
  alertsRef.current = containerProps?.fetchAlerts;
  const syncConfigRef = useRef<RefreshFn | undefined>(containerProps?.fetchSyncConfig);
  syncConfigRef.current = containerProps?.fetchSyncConfig;

  // Cache `decl_rows_v1` chỉ có trong bộ nhớ, không ai nạp sẵn khi mở trang:
  // luôn tải từ máy chủ trước rồi mới đọc lại danh sách (task 14.2).
  const [initialLoaded, setInitialLoaded] = useState(false);
  const refreshFnRef = useRef(refreshRows);
  refreshFnRef.current = refreshRows;
  const isViewer = (legacyProps as { currentUser?: { role?: string } })?.currentUser?.role === 'viewer';
  useEffect(() => {
    let cancelled = false;
    // Cấu hình cột + đại lý + tổ đội + quy tắc cũng nằm trong cache nội bộ:
    // nạp trước rồi mới đọc lại danh sách để gán nhãn đúng ngay lần hiển thị đầu.
    // ui_layout_config_v1 là dữ liệu riêng từng tài khoản: khách (viewer) không gọi.
    const bootstrapKeys = isViewer
      ? ['hq_agencies_v1', 'team_roster_v1', 'kpi_rules_v2']
      : ['ui_layout_config_v1', 'hq_agencies_v1', 'team_roster_v1', 'kpi_rules_v2'];
    Promise.resolve()
      .then(() => refreshSharedKeys(bootstrapKeys))
      .catch((error) => console.warn('Không thể tải cấu hình cột từ máy chủ', error))
      .then(() => refreshFnRef.current?.())
      .catch((error) => console.warn('Không thể tải danh sách tờ khai từ máy chủ', error))
      .then(async () => {
        if (cancelled) return;
        // Chế độ xem trước import quay lại thì reset phiên như cũ; còn nạp danh sách
        // thường (mode saved) phải giữ filter — deep-link noStaff=1 và preset tự áp (cng-bsed).
        const keepFilters = modeRef.current === 'saved';
        await loadRef.current?.({ bypassConfirm: true, preserveFilters: keepFilters });
        if (!cancelled) setInitialLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isViewer]);

  const lastTokenRef = useRef(refreshToken);
  useEffect(() => {
    if (lastTokenRef.current === refreshToken) return;
    lastTokenRef.current = refreshToken;
    if (refreshToken > 0) {
      loadRef.current?.({ bypassConfirm: true, preserveFilters: true });
      void alertsRef.current?.();
      void syncConfigRef.current?.();
    }
  }, [refreshToken]);

  // Chưa tải xong lần đầu thì chưa kết luận "Chưa có tờ khai nào".
  const empty = initialLoaded && containerProps?.mode === 'saved' && !containerProps?.hasRows;
  const emptyCopy = IMPORT_COPY.list.empty;

  // Ô "Chưa gán nhân viên/tổ đội" trên dải số liệu bấm được để lọc nhanh.
  const queryFilter = containerProps?.listControlsPanelProps?.queryFilterControlsProps;
  const summaryCardActions = {
    missingStaff: {
      active: Boolean(queryFilter?.filterNoStaff),
      onToggle: (value: boolean) => queryFilter?.onFilterNoStaffChange?.(value),
    },
    missingTeam: {
      active: Boolean(queryFilter?.filterNoTeam),
      onToggle: (value: boolean) => queryFilter?.onFilterNoTeamChange?.(value),
    },
    needsReconcile: {
      active: Boolean(queryFilter?.filterNeedsReconcile),
      onToggle: (value: boolean) => queryFilter?.onFilterNeedsReconcileChange?.(value),
    },
  };

  // "Danh sách tờ khai đã xóa" nằm trong menu Công cụ của panel điều khiển.
  const listToolsContent =
    containerProps?.canViewSavedRows && containerProps?.onOpenDeletedList ? (
      <button
        type="button"
        data-testid="deleted-list-trigger"
        onClick={() => containerProps.onOpenDeletedList()}
        className="flex w-full min-h-9 items-center gap-2 rounded-md px-2 text-left text-sm text-[color:var(--ds-text-primary)] transition-colors hover:bg-[color:var(--ds-surface-muted)]"
      >
        {IMPORT_COPY.list.deletedTrigger}
      </button>
    ) : null;

  return (
    <div ref={containerProps?.rootRef} className="space-y-3">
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
          <DataImporterSummaryCards
            {...containerProps?.summaryCardsProps}
            cardActions={summaryCardActions}
          />
          <DataImporterUpdatedRowsBanner {...containerProps?.updatedRowsBannerProps} />
          <DataImporterListControlsPanel
            {...containerProps?.listControlsPanelProps}
            toolsContent={listToolsContent}
          />
          <DataImporterResultsPanel {...containerProps?.resultsPanelProps} />
          <DataImporterResultsFooter {...containerProps?.resultsFooterProps} />
        </>
      )}
    </div>
  );
}
