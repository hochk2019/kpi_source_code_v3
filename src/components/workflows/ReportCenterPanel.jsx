import React, { Suspense } from "react";
import {
  AppShellLoadingState,
} from "@/components/appShell/AppShellAsyncStates.jsx";
import {
  APP_SHELL_WORKFLOW_TARGETS,
} from "@/components/appShell/appShellWorkflowState.js";
import { PageLayout } from "@/components/layout/PageLayout";

const ReportViewer = React.lazy(() => import("@/components/ReportViewer"));

function ReportSurfaceFallback() {
  return (
    <div className="flex h-48 items-center justify-center rounded-2xl border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
      <AppShellLoadingState
        title="Đang tải báo cáo"
        description="Bề mặt báo cáo đang được chuẩn bị."
      />
    </div>
  );
}

export default function ReportCenterPanel({
  canExport = true,
  currentUser = null,
  onNavigate,
}) {
  return (
    <PageLayout title="Báo cáo KPI">
      <div id={APP_SHELL_WORKFLOW_TARGETS.reports.dashboard} tabIndex={-1}>
        <Suspense fallback={<ReportSurfaceFallback />}>
          <ReportViewer canExport={canExport} currentUser={currentUser} onNavigate={onNavigate} />
        </Suspense>
      </div>
    </PageLayout>
  );
}
