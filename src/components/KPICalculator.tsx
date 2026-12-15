import React, { Suspense, useEffect } from 'react';
import { t } from '@/lib/i18n.js';

import { TabsContent } from '@/components/ui/tabs';
import { useKpiPermissions } from '@/hooks/useKpiPermissions.js';
import type { AuthAccountView } from '@/types/index.js';

import {
  APP_SHELL_FALLBACK_TAB,
  getAppShellAccess,
} from '@/lib/appShellNavigation';
import { getAppTabRootId } from '@/components/appShell/appShellWorkflowState.js';
import AppShellFrame from '@/components/appShell/AppShellFrame';
import useKpiShellState from '@/components/appShell/useKpiShellState.js';
import { useNavigationState } from '@/hooks/useNavigationState';
import { emitCommand } from '@/lib/commandBus.js';
import { SectionSurface } from '@/components/designSystem/shellPrimitives.tsx';
import RuntimeErrorBoundary from '@/components/errorBoundaries/RuntimeErrorBoundary.jsx';
import PageSkeleton from '@/components/PageSkeleton';
import {
  getDefaultDeviceHint,
  recordScreenRenderMetric,
  startWebVitalsCapture,
} from '@/lib/frontendPerformanceTelemetry.js';

// ─── Route-Level Lazy Loading (all 13 Page_Modules) ────────────────────────

const PAGE_MODULES = {
  DataImporter: React.lazy(() => import('./DataImporter.tsx')),
  RulesEditor: React.lazy(() => import('./RulesEditor.tsx')),
  ReportViewer: React.lazy(() => import('./ReportViewer')),
  TeamManager: React.lazy(() => import('./TeamManager.tsx')),
  MSTAssignment: React.lazy(() => import('./MstHqContainer')),
  KPIAdjustments: React.lazy(() => import('@/components/point-slips/PointSlipsPage.jsx')),
  AccountManager: React.lazy(() => import('./AccountManager.tsx')),
  DataHealthDashboard: React.lazy(() => import('./DataHealthDashboard.tsx')),
  AuditLog: React.lazy(() => import('./AuditLog.tsx')),
  ReportCenter: React.lazy(() => import('@/components/workflows/ReportCenterPanel.jsx')),
  // admin-area-upgrade D1 (design 2.5): mot entry lazy cho trang Quan tri; moi muc la chunk rieng.
  AdminPage: React.lazy(() => import('./admin/AdminPage.tsx')),
} as const;

const ExportAuditReport = React.lazy(() => import('./ExportAuditReport'));

// ─── Types ─────────────────────────────────────────────────────────────────

interface TabPanelLoadingStateProps {
  tabLabel: string;
}

interface TabPanelProps {
  children: React.ReactNode;
  panelRootId: string;
  tabLabel: string;
  panelClassName?: string;
}

interface KPICalculatorProps {
  auth: AuthAccountView | null | undefined;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  navigationIntent?: { tab: string; focus: string | null; nonce: number } | null;
  accountAuth?: AuthAccountView | null;
  topBarEnd?: React.ReactNode;
  onLoginRequest?: () => void;
  onLogoutRequest?: () => void;
  onChangePasswordRequest?: () => void;
  // design 2.3: false khi phien khoi dong chua tai xong.
  authResolved?: boolean;
}

// ─── Helper Components ─────────────────────────────────────────────────────

const TabPanelLoadingState = ({ tabLabel }: TabPanelLoadingStateProps) => (
  <div aria-live="polite" role="status">
    <span className="sr-only">{t('shell.loading', { module: tabLabel })}</span>
    <PageSkeleton />
  </div>
);

const TabPanel = ({ children, panelRootId, tabLabel, panelClassName = 'ds-panel__inner' }: TabPanelProps) => (
  <RuntimeErrorBoundary
    level="panel"
    title={t('shell.error.title', { module: tabLabel })}
    description={t('shell.error.desc')}
  >
    <div className={panelClassName} id={panelRootId} tabIndex={-1}>
      <Suspense fallback={<TabPanelLoadingState tabLabel={tabLabel} />}>{children}</Suspense>
    </div>
  </RuntimeErrorBoundary>
);

const KPICalculator = ({
  auth,
  activeTab = APP_SHELL_FALLBACK_TAB,
  onTabChange,
  navigationIntent = null,
  accountAuth,
  topBarEnd,
  onLoginRequest,
  onLogoutRequest,
  onChangePasswordRequest,
  authResolved = true,
}: KPICalculatorProps) => {

  const {
    effectiveAuth,
    canImportEdit,
    canImportUpload,
    canMstEdit,
    canRulesEdit,
    canTeamsEdit,
    canManageAccounts,
    canExportReports,
    canManageSync,
    canManageAlerts,
    canViewAudit,
    canManageDataHealth,
    canViewDataHealth,
  } = useKpiPermissions(auth);

  const {
    currentSection,
    currentTab,
    handleTabChange,
    loadedTabs,
    navigationSections,
    requestTabNavigation,
    tabValue,
  } = useKpiShellState({
    activeTab,
    currentUser: effectiveAuth,
    onTabChange,
    navigationIntent,
    authResolved,
  });
  const adminViews = getAppShellAccess(effectiveAuth).adminViews;

  // Preserve scroll/filter state per Page_Module across same-session tab
  // navigation: auto-saves on tab leave, auto-restores on return. (Req 4.4)
  useNavigationState(tabValue);

  useEffect(() => {

    import('./ReportViewer');

  }, []);

  useEffect(() => {
    if (!tabValue) {
      return undefined;
    }

    const now = () =>
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();

    const startAt = now();
    let firstFrameId: number | null = null;
    let secondFrameId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const flushMetric = () => {
      const durationMs = Math.max(0, now() - startAt);
      recordScreenRenderMetric({
        screen: tabValue,
        durationMs,
        slowThresholdMs: 800,
        source: 'tab_panel_render',
        deviceHint: getDefaultDeviceHint(),
      });
    };

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      firstFrameId = window.requestAnimationFrame(() => {
        secondFrameId = window.requestAnimationFrame(() => {
          flushMetric();
        });
      });
    } else {
      timeoutId = setTimeout(flushMetric, 0);
    }

    return () => {
      if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        if (firstFrameId != null) {
          window.cancelAnimationFrame(firstFrameId);
        }
        if (secondFrameId != null) {
          window.cancelAnimationFrame(secondFrameId);
        }
      }
      if (timeoutId != null) {
        clearTimeout(timeoutId);
      }
    };
  }, [tabValue]);

  useEffect(() => {
    const stopWebVitalsCapture = startWebVitalsCapture({ source: 'kpi_calculator' });
    return () => {
      stopWebVitalsCapture?.();
    };
  }, []);





  return (

    <div className="w-full px-4 sm:px-6 lg:px-8">
      <AppShellFrame
        sections={navigationSections}
        value={tabValue}
        onValueChange={handleTabChange}
        onTabReselect={onTabChange}
        currentTab={currentTab}
        currentSection={currentSection}
        accountAuth={accountAuth ?? null}
        topBarEnd={topBarEnd}
        onLogin={onLoginRequest}
        onLogout={onLogoutRequest}
        onChangePassword={onChangePasswordRequest}
        onOpenCommandCenter={() => emitCommand('open:command-center')}
      >


        <TabsContent value="mst-hq" className="ds-panel">

          {loadedTabs.has('mst-hq') ? (
            <TabPanel panelRootId={getAppTabRootId('mst-hq')} tabLabel="Gán MST và Đại lý">

              <PAGE_MODULES.MSTAssignment
                currentUser={effectiveAuth}
                canManageMst={canMstEdit}
                canManageHq={canMstEdit}
              />

            </TabPanel>
          ) : null}

        </TabsContent>



        <TabsContent value="import" className="ds-panel">

          {loadedTabs.has('import') ? (
            <TabPanel panelRootId={getAppTabRootId('import')} tabLabel="Tờ khai">

              <PAGE_MODULES.DataImporter
                canEdit={canImportEdit}
                canImportUpload={canImportUpload}
                currentUser={effectiveAuth}
                canManageSync={canManageSync}
                canManageAlerts={canManageAlerts}
              />

            </TabPanel>
          ) : null}

        </TabsContent>



        <TabsContent value="teams" className="ds-panel">

          {loadedTabs.has('teams') ? (
            <TabPanel panelRootId={getAppTabRootId('teams')} tabLabel="Quản lý tổ đội">

              <PAGE_MODULES.TeamManager canEdit={canTeamsEdit} currentUser={effectiveAuth} />

            </TabPanel>
          ) : null}

        </TabsContent>



        <TabsContent value="rules" className="ds-panel">

          {loadedTabs.has('rules') ? (
            <TabPanel panelRootId={getAppTabRootId('rules')} tabLabel="Quy tắc KPI">

              <PAGE_MODULES.RulesEditor canEdit={canRulesEdit} currentUser={effectiveAuth} />

            </TabPanel>
          ) : null}

        </TabsContent>



        <TabsContent value="adjustments" className="ds-panel">

          {loadedTabs.has('adjustments') ? (
            <TabPanel panelRootId={getAppTabRootId('adjustments')} tabLabel="Điểm cộng trừ">

              <PAGE_MODULES.KPIAdjustments
                currentUser={effectiveAuth}
                onNavigate={requestTabNavigation}
              />

            </TabPanel>
          ) : null}

        </TabsContent>



        <TabsContent value="reports" className="ds-panel">

          {loadedTabs.has('reports') ? (
            <TabPanel panelRootId={getAppTabRootId('reports')} tabLabel="Báo cáo KPI">

              <PAGE_MODULES.ReportCenter
                canExport={canExportReports}
                canViewAudit={canViewAudit}
                currentUser={effectiveAuth}
                onNavigate={requestTabNavigation}
              />

            </TabPanel>
          ) : null}

        </TabsContent>



        {canViewDataHealth && (

          <TabsContent value="health" className="ds-panel">

            {loadedTabs.has('health') ? (
              <TabPanel
                panelClassName="ds-panel__inner space-y-4"
                panelRootId={getAppTabRootId('health')}
                tabLabel="Sức khoẻ dữ liệu"
              >

                <SectionSurface id="app-workflow-health-sync" tabIndex={-1}>
                  <p className="text-sm text-ds-text-secondary">Kiểm tra đồng bộ, cảnh báo dữ liệu và backlog trước khi chuyển sang module xử lý tương ứng.</p>
                  <PAGE_MODULES.DataHealthDashboard currentUser={effectiveAuth} canManage={canManageDataHealth} />
                </SectionSurface>

              </TabPanel>
            ) : null}

          </TabsContent>

        )}



        {canManageAccounts && (

          <TabsContent value="accounts" className="ds-panel">

            {loadedTabs.has('accounts') ? (
              <TabPanel panelRootId={getAppTabRootId('accounts')} tabLabel="Tài khoản">

                <PAGE_MODULES.AccountManager currentUser={effectiveAuth} />

              </TabPanel>
            ) : null}

          </TabsContent>

        )}



        {canViewAudit && (

          <TabsContent value="audit" className="ds-panel">

            {loadedTabs.has('audit') ? (
              // Một cột: chia 5fr/3fr làm ExportAuditReport còn ~340px ở 1440, thẻ thống kê bị cắt chữ (cng-ebm).
              <TabPanel
                panelClassName="ds-panel__inner grid gap-6"
                panelRootId={getAppTabRootId('audit')}
                tabLabel="Nhật ký hệ thống"
              >

                <div className="space-y-6">

                  <PAGE_MODULES.AuditLog currentUser={effectiveAuth} />

                </div>

                <div className="space-y-6">

                  {/* @ts-expect-error ExportAuditReport is .jsx without TS types */}
                  <ExportAuditReport currentUser={effectiveAuth} embedded />

                </div>

              </TabPanel>
            ) : null}

          </TabsContent>

        )}



        {canViewAudit && (

          <TabsContent value="export-audit" className="ds-panel">

            {loadedTabs.has('export-audit') ? (
              <TabPanel panelRootId={getAppTabRootId('export-audit')} tabLabel="Xuất nhật ký">

                {/* @ts-expect-error ExportAuditReport is .jsx without TS types */}
                <ExportAuditReport currentUser={effectiveAuth} />

              </TabPanel>
            ) : null}

          </TabsContent>

        )}

        {(adminViews.length > 0 || !authResolved) && (
          <TabsContent value="admin" className="ds-panel">
            {loadedTabs.has('admin') ? (
              <TabPanel panelRootId={getAppTabRootId('admin')} tabLabel="Quản trị">
                <PAGE_MODULES.AdminPage currentUser={effectiveAuth} authResolved={authResolved} />
              </TabPanel>
            ) : null}
          </TabsContent>
        )}
      </AppShellFrame>
    </div >

  );

};



export default KPICalculator;

