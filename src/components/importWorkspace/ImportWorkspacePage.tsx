import { useCallback, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { History, Settings2, Table2, Upload } from 'lucide-react';
import { EmptyState, PermissionBanner } from '@/components/designSystem/primitives';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { refreshDeclRowsFromServer } from '@/lib/store.js';
import { ImportAnnouncerProvider } from './ImportLiveRegion';
import { resolveImportWorkspaceAccess } from './importWorkspaceAccess';
import type { ImportWorkspaceAccess, ImportWorkspaceTabId } from './importWorkspaceAccess';
import { IMPORT_COPY } from './importWorkspaceCopy';
import { IMPORT_WORKSPACE_FOCUS_TARGETS } from './importWorkspaceFocusTargets';
import DeclarationsListTab from '@/components/declarations/DeclarationsListTab.jsx';
import SyncStatusLine from '@/components/declarations/SyncStatusLine.jsx';
import { ImportWizard } from './importWizard/ImportWizard';
import { ImportHistoryTab } from './history/ImportHistoryTab';
import { ImportSettingsTab } from './settings/ImportSettingsTab';
import { useImportWorkspaceTab } from './useImportWorkspaceTab';

export interface ImportWorkspacePageProps {
  currentUser?: { username?: string; role?: string; permissions?: Record<string, unknown> } | null;
  /** Các props cũ dưới đây bị bỏ qua: quyền được tính lại từ currentUser. */
  canEdit?: boolean;
  canImportUpload?: boolean;
  canManageSync?: boolean;
  canManageAlerts?: boolean;
}

export interface ImportWorkspacePanelContext {
  access: ImportWorkspaceAccess;
  legacyProps: Record<string, unknown>;
  listRefreshToken: number;
  onCommitted: () => Promise<void>;
  onOpenList: () => void;
  onOpenSettings: () => void;
}

/** Điểm gắn panel thật (10.1, 8.2, 9.6, 7.17). Mặc định mọi panel là null. */
export type ImportWorkspaceRenderPanels = (
  context: ImportWorkspacePanelContext,
) => Partial<Record<ImportWorkspaceTabId, ReactNode>>;

const TAB_ICONS = {
  list: Table2,
  import: Upload,
  history: History,
  settings: Settings2,
} as const;

const FORCE_MOUNT_TABS: ReadonlySet<ImportWorkspaceTabId> = new Set(['list', 'import']);

const TRIGGER_CLASS =
  'inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-none bg-transparent px-3 py-2 text-sm md:h-9 font-medium text-ds-text-secondary shadow-none ' +
  'data-[state=active]:border-b-2 data-[state=active]:border-ds-accent data-[state=active]:bg-transparent ' +
  'data-[state=active]:font-semibold data-[state=active]:text-ds-text-primary data-[state=active]:shadow-none';

function focusIdOf(tab: ImportWorkspaceTabId): string | undefined {
  return tab === 'settings' ? undefined : IMPORT_WORKSPACE_FOCUS_TARGETS[tab];
}

// Khách xem công khai nhận tài khoản giả "guest" (getViewerAuth) — không có phiên máy chủ.
function isSignedIn(user: { username?: string } | null | undefined): boolean {
  return Boolean(user?.username) && user?.username !== 'guest';
}

export default function ImportWorkspacePage(
  props: ImportWorkspacePageProps & { renderPanels?: ImportWorkspaceRenderPanels },
) {
  const { renderPanels, ...legacyProps } = props;
  const copy = IMPORT_COPY;
  const access = useMemo(
    () => resolveImportWorkspaceAccess(props.currentUser),
    [props.currentUser],
  );
  const { activeTab, setActiveTab: setActiveTabRaw } = useImportWorkspaceTab(access.visibleTabs);
  const leaveGuardRef = useRef<(() => Promise<boolean>) | null>(null);
  const registerLeaveGuard = useCallback((guard: (() => Promise<boolean>) | null) => {
    leaveGuardRef.current = guard;
  }, []);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  // Rời tab Cấu hình nguồn khi còn thay đổi chưa lưu → hỏi xác nhận (design 9.6).
  const setActiveTab = useCallback(
    (tab: string) => {
      const guard = leaveGuardRef.current;
      if (guard && activeTabRef.current === 'settings' && tab !== 'settings') {
        void guard().then((ok) => {
          if (ok) setActiveTabRaw(tab);
        });
        return;
      }
      setActiveTabRaw(tab);
    },
    [setActiveTabRaw],
  );
  const [listRefreshToken, setListRefreshToken] = useState(0);

  const onCommitted = useCallback(async () => {
    await refreshDeclRowsFromServer();
    setListRefreshToken((n) => n + 1);
  }, []);
  const onOpenList = useCallback(() => setActiveTab('list'), [setActiveTab]);
  const onOpenSettings = useCallback(() => setActiveTab('settings'), [setActiveTab]);

  const onOpenImport = useCallback(() => setActiveTab('import'), [setActiveTab]);

  const overridePanels = renderPanels?.({
    access,
    legacyProps: legacyProps as Record<string, unknown>,
    listRefreshToken,
    onCommitted,
    onOpenList,
    onOpenSettings,
  }) ?? {};
  const panels = {
    list: (
      <DeclarationsListTab
        access={access}
        refreshToken={listRefreshToken}
        canOpenImport={access.visibleTabs.includes('import')}
        onOpenImport={onOpenImport}
        signedIn={isSignedIn(props.currentUser)}
      />
    ),
    history: <ImportHistoryTab access={access} onStartImport={onOpenImport} />,
    settings: <ImportSettingsTab access={access} registerLeaveGuard={registerLeaveGuard} />,
    import: (
      <ImportWizard
        access={access}
        currentUser={props.currentUser ?? null}
        onCommitted={onCommitted}
        onOpenList={onOpenList}
        onOpenSettings={onOpenSettings}
      />
    ),
    ...overridePanels,
  };

  if (access.visibleTabs.length === 0) {
    return (
      <ImportAnnouncerProvider>
        <EmptyState
          title={copy.permission.noAccess.title}
          description={copy.permission.noAccess.description}
        />
      </ImportAnnouncerProvider>
    );
  }

  const readOnly = !access.canUploadFile && !access.canSyncEcus && !access.canEditRows && !access.canReviewRows;

  return (
    <ImportAnnouncerProvider>
      <div className="flex flex-col gap-4">
        {readOnly ? (
          <PermissionBanner
            level="info"
            title={copy.permission.readOnly.title}
            description={copy.permission.readOnly.description}
          />
        ) : null}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          {/* R5.3: trạng thái đồng bộ xếp cùng hàng tab (hẹp thì tự xuống dòng) để đầu bảng
              Tờ khai lên cao hơn; nó cũng đúng ngữ nghĩa hơn vì đồng bộ là chuyện của cả vùng nhập. */}
          <div
            className="flex flex-wrap items-center gap-x-2 border-b border-ds-border-subtle"
            data-testid="import-tabrow"
          >
            <TabsList
              unstyled
              aria-label={copy.tabs.ariaLabel}
              className="flex min-w-0 items-center justify-start overflow-x-auto"
            >
              {access.visibleTabs.map((tab) => {
                const Icon = TAB_ICONS[tab];
                return (
                  <TabsTrigger
                    key={tab}
                    unstyled
                    value={tab}
                    id={focusIdOf(tab)}
                    className={TRIGGER_CLASS}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {copy.tabs[tab]}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            <div className="ml-auto flex min-w-0 items-center pl-1">
              <SyncStatusLine canSync={access.canSyncEcus === true} onFinished={onCommitted} />
            </div>
          </div>
          {access.visibleTabs.map((tab) => {
            const forceMount = FORCE_MOUNT_TABS.has(tab);
            const labelledBy = focusIdOf(tab);
            return (
              <TabsContent
                key={tab}
                value={tab}
                {...(forceMount ? { forceMount: true as const, hidden: activeTab !== tab } : {})}
                {...(labelledBy ? { 'aria-labelledby': labelledBy } : {})}
              >
                {panels[tab] ?? null}
              </TabsContent>
            );
          })}
        </Tabs>
      </div>
    </ImportAnnouncerProvider>
  );
}
