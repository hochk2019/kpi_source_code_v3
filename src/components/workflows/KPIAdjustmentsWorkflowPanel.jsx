import React from "react";
import KPIAdjustments from "@/components/KPIAdjustments.tsx";
import {
  APP_SHELL_WORKFLOW_TARGETS,
} from "@/components/appShell/appShellWorkflowState.js";

export default function KPIAdjustmentsWorkflowPanel({ currentUser = null, onNavigate }) {
  return (
    // Không đặt id `app-tab-root-adjustments` ở đây: TabPanel (KPICalculator) đã gắn id đó cho root của tab,
    // trùng id làm focus/điều hướng của shell nhắm sai phần tử.
    <div className="space-y-6">

      {/* Lumina Ivory Master Header */}
      <div className="flex items-center justify-between p-6 rounded-2xl bg-white/60 backdrop-blur-md border border-gray-200/50 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-teal-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none"></div>
        {/* Tên trang "Điểm KPI +/- Thêm" là h1 ở thanh trên của shell; khối này chỉ giữ mô tả + lối tắt (cng-6u2). */}
        <div className="relative z-10">
          <p className="text-sm text-gray-500">
            Quản lý, điều chỉnh và xét duyệt KPIs cộng trừ ngoài hệ thống.
          </p>
        </div>

        <div className="flex gap-3 relative z-10">
          <button
            type="button"
            onClick={() => onNavigate?.("reports", "dashboard")}
            className="px-4 py-2 rounded-xl border border-gray-200 bg-white/80 hover:bg-teal-50 text-sm font-medium text-gray-700 transition-colors shadow-sm"
          >
            Tác động KPI
          </button>
          <button
            type="button"
            onClick={() => onNavigate?.("reports", "export")}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-sm font-medium text-white transition-colors shadow-sm shadow-teal-500/20"
          >
            Mở Report Center
          </button>
        </div>
      </div>

      {/* Main Workspace Frame */}
      <div id={APP_SHELL_WORKFLOW_TARGETS.adjustments.review} tabIndex={-1} className="rounded-2xl bg-white/40 ring-1 ring-gray-200/50 p-2 shadow-sm">
        <KPIAdjustments currentUser={currentUser} />
      </div>

    </div>
  );
}
