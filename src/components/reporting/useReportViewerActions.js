import { useState } from "react";
import { useAppDialog } from "@/hooks/useAppDialog";

import {
  deleteReportingSchedule,
  saveReportingSchedule,
} from "../../../packages/api-client/src/reportingClient.js";
import {
  createScheduleDraft,
  toSchedulePayload,
} from "@/components/reporting/reportingScheduleDraft.js";
import { validateReportExportPermissionState } from "@/components/reporting/reportingExportState.js";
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
  const { alert, confirm } = useAppDialog();
  const [scheduleDraft, setScheduleDraft] = useState(() => createScheduleDraft());
  const [editingScheduleId, setEditingScheduleId] = useState("");
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const handleScheduleFieldChange = (field, value) => {
    setScheduleDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleToggleScheduleFormat = (format) => {
    setScheduleDraft((prev) => {
      const current = Array.isArray(prev.formats) ? [...prev.formats] : [];
      const index = current.indexOf(format);

      if (index >= 0) {
        current.splice(index, 1);
      } else {
        current.push(format);
      }

      if (!current.length) {
        current.push(format);
      }

      return { ...prev, formats: current };
    });
  };

  const handleToggleDeliveryChannel = (channel) => {
    setScheduleDraft((prev) => {
      const current = Array.isArray(prev.deliveryChannels) ? [...prev.deliveryChannels] : [];
      const index = current.indexOf(channel);

      if (index >= 0) {
        current.splice(index, 1);
      } else {
        current.push(channel);
      }

      return { ...prev, deliveryChannels: current };
    });
  };

  const handleEditSchedule = (schedule) => {
    setEditingScheduleId(schedule?.id || "");
    setScheduleDraft(createScheduleDraft(schedule));
  };

  const handleResetScheduleForm = () => {
    setEditingScheduleId("");
    setScheduleDraft(createScheduleDraft());
  };

  const handleSaveSchedule = async (event) => {
    event?.preventDefault?.();

    const payload = toSchedulePayload({ ...scheduleDraft, id: editingScheduleId });
    if (!payload.name || !payload.name.trim()) {
      toast.warning?.("Đặt tên cho lịch gửi báo cáo để dễ quản lý.", { prefix: false });
      return false;
    }

    if (!Array.isArray(payload.deliveryChannels) || !payload.deliveryChannels.length) {
      toast.warning?.("Chọn ít nhất một kênh giao báo cáo trước khi lưu.", { prefix: false });
      return false;
    }

    if (payload.deliveryChannels.includes("email") && !String(payload.recipients || "").trim()) {
      toast.warning?.(
        "Nhập danh sách email nhận báo cáo (ngăn cách bởi dấu phẩy hoặc xuống dòng).",
        { prefix: false },
      );
      return false;
    }

    setScheduleSaving(true);
    try {
      const saved = await saveReportingSchedule(payload, { actor: "ui.report" });
      setEditingScheduleId(saved.id);
      setScheduleDraft(createScheduleDraft(saved));
      toast.success?.("Đã lưu lịch gửi", { prefix: false });
      return true;
    } catch (error) {
      console.error(error);
      toast.error?.(
        error?.message
          ? `${error.message} Kiểm tra lại thông tin lịch gửi rồi thử lại.`
          : "Không lưu được lịch gửi. Kiểm tra lại email nhận và kênh giao rồi thử lại.",
        { prefix: false },
      );
      return false;
    } finally {
      setScheduleSaving(false);
    }
  };

  const handleDeleteSchedule = async (schedule) => {
    if (!schedule?.id) {
      return;
    }

    const confirmed = await confirm(`Xoá lịch gửi "${schedule.name || "Báo cáo KPI"}"?`, { variant: "destructive", confirmLabel: "Xóa" });
    if (!confirmed) {
      return;
    }

    try {
      const ok = await deleteReportingSchedule(schedule.id, { actor: "ui.report" });
      if (ok) {
        if (editingScheduleId === schedule.id) {
          handleResetScheduleForm();
        }

        toast.success?.("Đã xoá lịch gửi báo cáo.", { prefix: false });
      } else {
        toast.error?.("Không thể xoá lịch gửi báo cáo đã chọn.", { prefix: false });
      }
    } catch (error) {
      console.error(error);
      toast.error?.(error?.message || "Không thể xoá lịch gửi báo cáo.", { prefix: false });
    }
  };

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

  const handleExportCompanySummary = async () => {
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
      module.exportCompanySummary({
        range: report.range,
        rules: report.rules,
      }),
      "báo cáo tổng hợp công ty",
    );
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
    scheduleDraft,
    editingScheduleId,
    scheduleSaving,
    exporting,
    handleScheduleFieldChange,
    handleToggleScheduleFormat,
    handleToggleDeliveryChannel,
    handleEditSchedule,
    handleResetScheduleForm,
    handleSaveSchedule,
    handleDeleteSchedule,
    handleExportStaffAll,
    handleExportCompanySummary,
    handleExportStaffDetail,
    handleExportTeamAll,
    handleExportTeamDetail,
  };
}

export default useReportViewerActions;
