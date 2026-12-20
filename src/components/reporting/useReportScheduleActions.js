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
import { toast } from "@/shared/toast.js";

export function useReportScheduleActions() {
  const { confirm } = useAppDialog();
  const [scheduleDraft, setScheduleDraft] = useState(() => createScheduleDraft());
  const [editingScheduleId, setEditingScheduleId] = useState("");
  const [scheduleSaving, setScheduleSaving] = useState(false);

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

  return {
    scheduleDraft,
    editingScheduleId,
    scheduleSaving,
    handleScheduleFieldChange,
    handleToggleScheduleFormat,
    handleToggleDeliveryChannel,
    handleEditSchedule,
    handleResetScheduleForm,
    handleSaveSchedule,
    handleDeleteSchedule,
  };
}

export default useReportScheduleActions;
