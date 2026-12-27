import React, { useState } from "react";

import {
  SectionHeader,
  SectionSurface,
  SectionToolbar,
} from "@/components/designSystem/shellPrimitives.tsx";
import {
  AppDialog,
  AppDialogContent,
  AppDialogDescription,
  AppDialogHeader,
  AppDialogTitle,
} from "@/components/designSystem/primitives.jsx";
import ScheduleFormDialog from "@/components/reporting/schedule/ScheduleFormDialog.jsx";
import ScheduleTable from "@/components/reporting/schedule/ScheduleTable.jsx";
import ScheduleTestSendPanel from "@/components/reporting/schedule/ScheduleTestSendPanel.jsx";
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
  deliveryRuntime = null,
  deliveryRuns = [],
  onTestSend,
}) {
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [testScheduleId, setTestScheduleId] = useState("");
  const savedSchedule = schedules.find((schedule) => schedule.id === editingScheduleId);
  const testSchedule = schedules.find((schedule) => schedule.id === testScheduleId);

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
          deliveryRuntime={deliveryRuntime}
          onEdit={openEditDialog}
          onDelete={onDeleteSchedule}
          onTestSend={onTestSend ? (schedule) => setTestScheduleId(schedule.id) : undefined}
        />

        {Array.isArray(deliveryRuns) && deliveryRuns.length > 0 ? (
          <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
            <table aria-label="Nhật ký gửi báo cáo" className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-left text-xs text-[color:var(--ds-text-muted)]">
                  <th className="px-3 py-2 font-medium">Thời điểm</th>
                  <th className="px-3 py-2 font-medium">Lịch</th>
                  <th className="px-3 py-2 font-medium">Kỳ chạy lịch</th>
                  <th className="px-3 py-2 font-medium">Kết quả</th>
                  <th className="px-3 py-2 font-medium">Tệp đính kèm</th>
                </tr>
              </thead>
              <tbody>
                {deliveryRuns.map((run) => (
                  <tr key={run.id} className="border-b border-[color:var(--ds-border-subtle)] last:border-0">
                    <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">{run.createdAt || "—"}</td>
                    <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">{run.scheduleId || "—"}</td>
                    <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">
                      {run.periodKey?.startsWith("test:") ? "Gửi thử" : run.periodKey || "—"}
                    </td>
                    <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">
                      {run.status === "sent" ? "Đã gửi" : run.error || "Lỗi gửi"}
                    </td>
                    <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">{run.attachmentName || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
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
        testSendPanel={onTestSend && savedSchedule ? (
          <ScheduleTestSendPanel
            key={savedSchedule.id}
            schedule={savedSchedule}
            senderAddress={deliveryRuntime?.senderAddress}
            onSend={onTestSend}
            disabled={scheduleSaving}
          />
        ) : null}
      />
      {onTestSend && testSchedule ? (
        <AppDialog open onOpenChange={(open) => { if (!open) setTestScheduleId(""); }}>
          <AppDialogContent size="md" className="max-h-[calc(100vh-2rem)] overflow-y-auto">
            <AppDialogHeader>
              <AppDialogTitle>Gửi thử lịch báo cáo</AppDialogTitle>
              <AppDialogDescription>{testSchedule.name}</AppDialogDescription>
            </AppDialogHeader>
            <ScheduleTestSendPanel
              key={testSchedule.id}
              schedule={testSchedule}
              senderAddress={deliveryRuntime?.senderAddress}
              onSend={onTestSend}
            />
          </AppDialogContent>
        </AppDialog>
      ) : null}
    </SectionSurface>
  );
}

export default ScheduleView;
