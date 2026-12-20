import React from "react";

import { ScheduleView } from "@/components/reporting/schedule/ScheduleView.jsx";
import useReportScheduleActions from "@/components/reporting/useReportScheduleActions.js";
import useReportingSchedules from "@/components/reporting/useReportingSchedules.js";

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

  const schedules = Array.isArray(scheduleReadModel.items) ? scheduleReadModel.items : [];
  const nextScheduleRun = nextActiveSchedule(schedules);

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
      />
    </div>
  );
}
