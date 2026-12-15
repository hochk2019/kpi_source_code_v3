import React, { Suspense } from "react";
import {
  AppShellLoadingState,
} from "@/components/appShell/AppShellAsyncStates.jsx";
import {
  APP_SHELL_WORKFLOW_TARGETS,
} from "@/components/appShell/appShellWorkflowState.js";
import { resolveAdminViews } from "@/components/admin/adminAccess.js";
import { History } from "lucide-react";
import { PageLayout } from "@/components/layout/PageLayout";

const ReportViewer = React.lazy(() => import("@/components/ReportViewer"));

// Nut loi tat dieu huong cap trang: huong C dung be mat phang, khong accent o day —
// accent nam ben trong cac view bao cao (toi da 2 diem nhan moi man hinh).
const SHORTCUT_BUTTON_CLASS =
  "inline-flex items-center gap-2 rounded-full border border-[color:var(--ds-border-strong)] " +
  "bg-[color:var(--ds-surface-card)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ds-text-primary)] " +
  "transition-colors hover:bg-[color:var(--ds-surface-muted)] " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";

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
  // admin-area-upgrade D6 (design 2.2): nut "Lich su xuat" hien khi nguoi dung co muc log trong
  // trang Quan tri; dieu huong bang id tab cu export-audit — alias machinery tiem view=log&area=export.
  const canViewExportLog = resolveAdminViews(currentUser?.permissions).includes("log");
  return (
    <PageLayout title="Báo cáo KPI">
    <div className="space-y-6">

      {/* Hang subhead phang trong shell (task 1.3): mo ta + loi tat, khong khung card —
          ten trang "Báo cáo KPI" la h1 o thanh tren cua shell (cng-6u2). */}
      <div
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
        id={APP_SHELL_WORKFLOW_TARGETS.reports.scope}
        tabIndex={-1}
      >
        <p className="text-sm text-[color:var(--ds-text-secondary)]">
          Xem chi tiết KPI theo nhân viên và tổ đội, theo dõi điểm cộng trừ và lịch gửi báo cáo.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate?.("adjustments", "publish")}
            className={SHORTCUT_BUTTON_CLASS}
          >
            Xét duyệt điểm cộng trừ
          </button>
          {canViewExportLog && (
            <button
              type="button"
              onClick={() => onNavigate?.("export-audit")}
              className={SHORTCUT_BUTTON_CLASS}
            >
              <History size={14} aria-hidden="true" /> Lịch sử xuất
            </button>
          )}
        </div>
      </div>

      {/* Report Viewer nhúng: các view bên trong đã có bề mặt riêng, không bọc card lồng. */}
      <div id={APP_SHELL_WORKFLOW_TARGETS.reports.dashboard} tabIndex={-1}>
        <Suspense fallback={<ReportSurfaceFallback />}>
          <ReportViewer canExport={canExport} currentUser={currentUser} onNavigate={onNavigate} />
        </Suspense>
      </div>

      {/* Export & audit da chuyen vao view "Lich gui bao cao" cua report center va tab audit rieng (ui-refresh-2026 task 2.2). */}
      <div id={APP_SHELL_WORKFLOW_TARGETS.reports.export} tabIndex={-1} />

    </div>
    </PageLayout>
  );
}
