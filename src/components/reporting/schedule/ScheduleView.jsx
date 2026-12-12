import React, { useState } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import {
  SectionHeader,
  SectionSurface,
  SectionToolbar,
} from "@/components/designSystem/shellPrimitives.tsx";
import ScheduleFormDialog from "@/components/reporting/schedule/ScheduleFormDialog.jsx";
import ScheduleTable from "@/components/reporting/schedule/ScheduleTable.jsx";
import { formatScheduleNextRunLabel } from "@/components/reporting/schedule/scheduleUtils.js";
import { cn } from "@/lib/utils";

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
          ? "Read model tháng mặc định sẵn sàng"
          : "Read model tháng mặc định chưa sẵn sàng"}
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
  exportAuditContent = null,
}) {
  const [activeTab, setActiveTab] = useState("schedules");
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
    <SectionSurface className={activeTab === "exports" ? "" : "print:hidden"} aria-label="Lịch gửi báo cáo KPI">
      <SectionHeader
        className="print:hidden"
        title="Lịch gửi báo cáo"
        titleAs="h3"
        info="Quản lý lịch phát hành báo cáo và lịch sử xuất file trong cùng một khu vực."
        meta={
          <ScheduleMeta
            nextScheduleRun={nextScheduleRun}
            scheduleAggregateStatus={scheduleAggregateStatus}
            scheduleCount={schedules.length}
          />
        }
      />

      <TabsPrimitive.Root value={activeTab} onValueChange={setActiveTab} className="mt-4">
        <TabsPrimitive.List aria-label="Khu vực lịch gửi báo cáo" className="flex flex-wrap items-center gap-1 border-b border-[color:var(--ds-border-subtle)] pb-2 print:hidden">
          {[
            ["schedules", "Lịch gửi"],
            ["exports", "Lịch sử xuất"],
          ].map(([value, label]) => (
            <TabsPrimitive.Trigger
              key={value}
              value={value}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium",
                "text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]",
                "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent-ring)]",
                "data-[state=active]:bg-[color:var(--ds-nav-active-bg)] data-[state=active]:text-[color:var(--ds-text-inverse)]",
              )}
            >
              {label}
            </TabsPrimitive.Trigger>
          ))}
        </TabsPrimitive.List>

        <TabsPrimitive.Content value="schedules" className="mt-4 space-y-4 focus:outline-none">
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
        </TabsPrimitive.Content>

        <TabsPrimitive.Content value="exports" className="mt-4 focus:outline-none">
          {exportAuditContent}
        </TabsPrimitive.Content>
      </TabsPrimitive.Root>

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
