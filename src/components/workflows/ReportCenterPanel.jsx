import React, { Suspense } from "react";
import {
  AppShellLoadingState,
} from "@/components/appShell/AppShellAsyncStates.jsx";
import {
  APP_SHELL_WORKFLOW_TARGETS,
} from "@/components/appShell/appShellWorkflowState.js";
import { Download } from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";

const ReportViewer = React.lazy(() => import("@/components/ReportViewer"));

function ReportSurfaceFallback({ label }) {
  return (
    <div className="flex items-center justify-center h-48 bg-white/40 backdrop-blur-md rounded-2xl border border-gray-100">
      <AppShellLoadingState
        title={`Đang tải ${label}`}
        description="Report center đang chuẩn bị bề mặt báo cáo cho workflow hiện tại."
      />
    </div>
  );
}

export default function ReportCenterPanel({
  canExport = true,
  canViewAudit = false,
  currentUser = null,
  onNavigate,
}) {
  return (
    <PageLayout title="Report Center">
    <div className="space-y-6">

      {/* Lumina Ivory Master Header */}
      <div className="flex items-center justify-between p-6 rounded-2xl bg-white/60 backdrop-blur-md border border-gray-200/50 shadow-sm relative overflow-hidden" id={APP_SHELL_WORKFLOW_TARGETS.reports.scope} tabIndex={-1}>
        <div className="absolute top-0 left-0 w-64 h-64 bg-indigo-500/5 rounded-full blur-3xl -ml-20 -mt-20 pointer-events-none"></div>
        {/* Tên trang "Báo cáo KPI" là h1 ở thanh trên của shell; khối này chỉ giữ mô tả + lối tắt (cng-6u2). */}
        <div className="relative z-10">
          <p className="text-sm text-gray-500">
            Theo dõi Drill-down, Insights và quản lý lịch gửi báo cáo.
          </p>
        </div>

        <div className="flex gap-3 relative z-10">
          <button
            type="button"
            onClick={() => onNavigate?.("adjustments", "publish")}
            className="px-4 py-2 rounded-xl border border-gray-200 bg-white/80 hover:bg-indigo-50 text-sm font-medium text-gray-700 transition-colors shadow-sm"
          >
            Đối chiếu Điều chỉnh
          </button>
          {canViewAudit && (
            <button
              type="button"
              onClick={() => onNavigate?.("audit")}
              className="px-4 py-2 flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors shadow-sm shadow-indigo-500/20"
            >
              <Download size={14} /> Audit Trail
            </button>
          )}
        </div>
      </div>

      {/* Report Viewer Embed */}
      <div id={APP_SHELL_WORKFLOW_TARGETS.reports.dashboard} tabIndex={-1} className="rounded-2xl bg-white/40 ring-1 ring-gray-200/50 p-2 shadow-sm">
        <Suspense fallback={<ReportSurfaceFallback label="report center" />}>
          <ReportViewer canExport={canExport} currentUser={currentUser} onNavigate={onNavigate} />
        </Suspense>
      </div>

      {/* Export & audit da chuyen vao view "Lich gui bao cao" cua report center va tab audit rieng (ui-refresh-2026 task 2.2). */}
      <div id={APP_SHELL_WORKFLOW_TARGETS.reports.export} tabIndex={-1} />

    </div>
    </PageLayout>
  );
}
