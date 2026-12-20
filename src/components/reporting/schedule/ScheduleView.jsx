import React, { useState } from "react";

import {
  SectionHeader,
  SectionSurface,
  SectionToolbar,
} from "@/components/designSystem/shellPrimitives.tsx";
import ScheduleFormDialog from "@/components/reporting/schedule/ScheduleFormDialog.jsx";
import ScheduleTable from "@/components/reporting/schedule/ScheduleTable.jsx";
import { formatScheduleNextRunLabel } from "@/components/reporting/schedule/scheduleUtils.js";

const PRIMARY_BUTTON_CLASS =
  "rounded bg-[color:var(--ds-accent)] px-3 py-2 text-sm font-semibold text-[color:var(--ds-text-inverse)] shadow-sm transition-colors hover:bg-[color:var(--ds-accent-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] disabled:cursor-not-allowed disabled:opacity-60";
const META_PILL_CLASS =
  "rounded-full border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--ds-text-secondary)]";

function ScheduleMeta({ nextScheduleRun, scheduleAggregateStatus, scheduleCount }) {
  return (
    <>
      <span className={META_PILL_CLASS}>{scheduleCount} lịch gửi</span>
      <span className={META_PILL_CLASS}>
        {nextScheduleRun
          ? `Lịch sắp chạy: ${formatScheduleNextRunLabel(nextScheduleRun.nextRun)}`
          : "Chưa có lịch chạy tự động"}
      </span>
      <span className={META_PILL_CLASS}>
        {scheduleAggregateStatus?.available
          ? "Dữ liệu tháng mặc định đã sẵn sàng để gửi"
          : "Dữ liệu tháng mặc định chưa sẵn sàng để gửi"}
      </span>
    </>
  );
}

export function ScheduleView({
  nextScheduleRun = null,
  scheduleAggregateStatus = null,
  scheduleDraft = {},
  editingScheduleId = "",
  scheduleSaving = false,
  onSubmitSchedule,
  onScheduleFieldChange,
  onToggleScheduleFormat,
  onToggleDeliveryChannel,
  onResetScheduleForm,
  onEditSchedule,
  onDeleteSchedule,
  schedules = [],
}) {
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);

  const openCreateDialog = () => {
    onResetScheduleForm?.();
    setScheduleDialogOpen(true);
  };

  const openEditDialog = (schedule) => {
    onEditSchedule?.(schedule);
    setScheduleDialogOpen(true);
  };

  const cancelEditing = () => {
    onResetScheduleForm?.();
    setScheduleDialogOpen(false);
  };

  return (
    <SectionSurface className="print:hidden" aria-label="Lịch gửi báo cáo KPI">
      <SectionHeader
        className="print:hidden"
        title="Lịch gửi báo cáo"
        titleAs="h3"
        info="Quản lý lịch phát hành báo cáo Excel/PDF theo tuần hoặc tháng."
        meta={
          <ScheduleMeta
            nextScheduleRun={nextScheduleRun}
            scheduleAggregateStatus={scheduleAggregateStatus}
            scheduleCount={schedules.length}
          />
        }
      />

      <div className="mt-4 space-y-4">
        <SectionToolbar
          actions={
            <button type="button" onClick={openCreateDialog} className={PRIMARY_BUTTON_CLASS}>
              Tạo lịch gửi
            </button>
          }
        >
          <div className="text-sm text-[color:var(--ds-text-secondary)]">
            Danh sách lịch phát hành Excel/PDF theo tuần hoặc tháng.
          </div>
        </SectionToolbar>

        <ScheduleTable
          schedules={schedules}
          scheduleAggregateStatus={scheduleAggregateStatus}
          onEdit={openEditDialog}
          onDelete={onDeleteSchedule}
        />
      </div>

      <ScheduleFormDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        scheduleDraft={scheduleDraft}
        editingScheduleId={editingScheduleId}
        saving={scheduleSaving}
        onSubmit={onSubmitSchedule}
        onFieldChange={onScheduleFieldChange}
        onToggleFormat={onToggleScheduleFormat}
        onToggleDeliveryChannel={onToggleDeliveryChannel}
        onReset={cancelEditing}
        nextScheduleRun={nextScheduleRun}
        scheduleAggregateStatus={scheduleAggregateStatus}
      />
    </SectionSurface>
  );
}

export default ScheduleView;
