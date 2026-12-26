import React, { useCallback, useEffect, useState } from "react";

import { ScheduleView } from "@/components/reporting/schedule/ScheduleView.jsx";
import useReportScheduleActions from "@/components/reporting/useReportScheduleActions.js";
import useReportingSchedules from "@/components/reporting/useReportingSchedules.js";
import {
  fetchReportDeliveryRuns,
  testSendReportingSchedule,
} from "../../../../packages/api-client/src/reportingClient.js";
import { toast } from "@/shared/toast.js";

function nextActiveSchedule(items) {
  const activeSchedules = (items || []).filter((item) => item && item.active && item.nextRun);
  return activeSchedules
    .slice()
    .sort((a, b) => new Date(a.nextRun || 0).getTime() - new Date(b.nextRun || 0).getTime())[0] || null;
}

export default function AdminScheduleView() {
  const scheduleReadModel = useReportingSchedules();
  const {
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
  } = useReportScheduleActions();
  const [deliveryRuns, setDeliveryRuns] = useState([]);

  const loadRuns = useCallback(() => {
    fetchReportDeliveryRuns()
      .then((payload) => {
        setDeliveryRuns(Array.isArray(payload?.items) ? payload.items : []);
      })
      .catch(() => {
        setDeliveryRuns([]);
      });
  }, []);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  const schedules = Array.isArray(scheduleReadModel.items) ? scheduleReadModel.items : [];
  const nextScheduleRun = nextActiveSchedule(schedules);

  const handleTestSend = async (schedule) => {
    if (!schedule?.id) return;
    try {
      const result = await testSendReportingSchedule(schedule.id);
      if (result?.ok === false) {
        toast.error?.(result.error || "Gửi thử chưa thành công.", { prefix: false });
      } else {
        toast.success?.("Đã gửi thử lịch báo cáo.", { prefix: false });
      }
      loadRuns();
    } catch (error) {
      toast.error?.(error?.message || "Gửi thử chưa thành công.", { prefix: false });
    }
  };

  return (
    <div id="report-viewer-schedule">
      <ScheduleView
        nextScheduleRun={nextScheduleRun}
        scheduleAggregateStatus={scheduleReadModel.aggregateStatus}
        scheduleDraft={scheduleDraft}
        editingScheduleId={editingScheduleId}
        scheduleSaving={scheduleSaving}
        onSubmitSchedule={handleSaveSchedule}
        onScheduleFieldChange={handleScheduleFieldChange}
        onToggleScheduleFormat={handleToggleScheduleFormat}
        onToggleDeliveryChannel={handleToggleDeliveryChannel}
        onResetScheduleForm={handleResetScheduleForm}
        onEditSchedule={handleEditSchedule}
        onDeleteSchedule={handleDeleteSchedule}
        schedules={schedules}
        deliveryRuntime={scheduleReadModel.deliveryRuntime}
        deliveryRuns={deliveryRuns}
        onTestSend={handleTestSend}
      />
    </div>
  );
}
