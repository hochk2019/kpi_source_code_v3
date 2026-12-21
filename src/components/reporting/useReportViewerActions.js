import { useState } from "react";
import { useAppDialog } from "@/hooks/useAppDialog";

import { validateReportExportPermissionState } from "@/components/reporting/reportingExportState.js";
import { buildCompanyExportDataset, buildReportExportFileName } from "@/components/reporting/reportViewerExportModel.js";
import { downloadReportXlsx } from "@/lib/reportExport/clientFileExport.js";
import useReportScheduleActions from "@/components/reporting/useReportScheduleActions.js";
import { toast } from "@/shared/toast.js";

let reportExporterPromise;

function loadReportExporterModule() {
  if (!reportExporterPromise) {
    reportExporterPromise = import("@/lib/reportExport.js");
  }

  return reportExporterPromise;
}

export function validateReportExportPermission({ canExport = true, summary = {} }) {
  return validateReportExportPermissionState({
    canExport,
    summary,
  });
}

export function useReportViewerActions({
  canExport = true,
  summary = {},
  report = {},
  exportColumns = {},
  reportLoading = false,
  reportError = "",
}) {
  const { alert } = useAppDialog();
  const scheduleActions = useReportScheduleActions();
  const [exporting, setExporting] = useState(false);

  const withExporter = async (runner, label = "báo cáo") => {
    setExporting(true);
    const stickyId = toast.sticky(`Đang xuất ${label}…`, {
      kind: "info",
      description: "Vui lòng chờ trong khi file Excel được tạo.",
    });

    try {
      const exporter = await loadReportExporterModule();
      await runner(exporter);
      toast.dismiss(stickyId);
      toast.success("Xuất báo cáo thành công.", { prefix: false });
    } catch (err) {
      toast.dismiss(stickyId);
      console.error("Khong the xuat bao cao", err);
      toast.error(err?.message || "Không thể xuất báo cáo.", { prefix: false });
    } finally {
      setExporting(false);
    }
  };

  const handleExportStaffAll = async () => {
    const message = validateReportExportPermissionState({
      canExport,
      summary,
      reportLoading,
      reportError,
    });
    if (message) {
      await alert(message);
      return;
    }

    await withExporter((module) =>
      module.exportAllStaffReport({
        range: report.range,
        rules: report.rules,
        columns: exportColumns,
      }),
      "báo cáo tất cả nhân viên",
    );
  };

  // spec company-view-redo L3: xuất ngay trên trình duyệt từ dữ liệu tab đang xem. Trước đây nút gửi
  // loại "companySummary" mà máy chủ không có nên luôn báo "Loại báo cáo không hợp lệ".
  const handleExportCompanySummary = async (overview) => {
    const message = validateReportExportPermissionState({
      canExport,
      summary,
      reportLoading,
      reportError,
    });
    if (message) {
      await alert(message);
      return;
    }
    setExporting(true);
    try {
      const dataset = buildCompanyExportDataset({ range: report.range, overview });
      await downloadReportXlsx(dataset, buildReportExportFileName(dataset.range, "xlsx", "doanh-nghiep"));
      toast.success("Đã xuất Excel theo doanh nghiệp.", { prefix: false });
    } catch (err) {
      toast.error(err?.message || "Không thể xuất báo cáo.", { prefix: false });
    } finally {
      setExporting(false);
    }
  };

  const handleExportStaffDetail = async (staffEntry) => {
    const message = validateReportExportPermissionState({
      canExport,
      summary,
      reportLoading,
      reportError,
    });
    if (message) {
      await alert(message);
      return;
    }

    await withExporter((module) =>
      module.exportStaffReport({
        staff: staffEntry,
        range: report.range,
        rules: report.rules,
        columns: exportColumns,
      }),
      `báo cáo nhân viên ${staffEntry?.name || ""}`,
    );
  };

  const handleExportTeamAll = async () => {
    const message = validateReportExportPermissionState({
      canExport,
      summary,
      reportLoading,
      reportError,
    });
    if (message) {
      await alert(message);
      return;
    }

    await withExporter((module) =>
      module.exportAllTeamReport({
        range: report.range,
        rules: report.rules,
        columns: exportColumns,
      }),
      "báo cáo tất cả đội nhóm",
    );
  };

  const handleExportTeamDetail = async (teamEntry) => {
    const message = validateReportExportPermissionState({
      canExport,
      summary,
      reportLoading,
      reportError,
    });
    if (message) {
      await alert(message);
      return;
    }

    await withExporter((module) =>
      module.exportTeamReport({
        team: teamEntry,
        range: report.range,
        rules: report.rules,
        columns: exportColumns,
      }),
      `báo cáo đội nhóm ${teamEntry?.name || ""}`,
    );
  };

  return {
    ...scheduleActions,
    exporting,
    handleExportStaffAll,
    handleExportCompanySummary,
    handleExportStaffDetail,
    handleExportTeamAll,
    handleExportTeamDetail,
  };
}

export default useReportViewerActions;
