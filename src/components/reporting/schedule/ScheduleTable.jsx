import React from "react";

import {
  describeScheduleChannels,
  describeScheduleFrequency,
  formatScheduleNextRunLabel,
  resolveScheduleDeliveryState,
  scheduleUsesEmailChannel,
} from "@/components/reporting/schedule/scheduleUtils.js";

const EDIT_BUTTON_CLASS =
  "rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs font-medium text-[color:var(--ds-text-secondary)] transition-colors hover:border-[color:var(--ds-border-strong)] hover:text-[color:var(--ds-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";
const DELETE_BUTTON_CLASS =
  "rounded border border-[color:var(--ds-destructive)] px-2 py-1 text-xs font-medium text-[color:var(--ds-destructive)] transition-colors hover:bg-[color:var(--ds-destructive-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";

function scheduleFormatsLabel(schedule) {
  return schedule?.formatsSummary || "EXCEL";
}

function scheduleRecipientsLabel(schedule) {
  if (!scheduleUsesEmailChannel(schedule)) {
    return "Không dùng email";
  }
  return schedule?.recipientsSummary || "Chưa cấu hình";
}

export function ScheduleTable({
  schedules = [],
  scheduleAggregateStatus,
  deliveryRuntime,
  onEdit,
  onDelete,
  onTestSend,
}) {
  return (
    <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
      <table aria-label="Bảng lịch gửi báo cáo" className="w-full min-w-[860px] text-sm">
        <thead>
          <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-left text-xs text-[color:var(--ds-text-muted)]">
            <th className="px-3 py-2 font-medium">Tên</th>
            <th className="px-3 py-2 font-medium">Tần suất</th>
            <th className="px-3 py-2 font-medium">Người nhận</th>
            <th className="px-3 py-2 font-medium">Lần gửi kế tiếp</th>
            <th className="px-3 py-2 font-medium">Trạng thái</th>
            <th className="px-3 py-2 text-right font-medium">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {schedules.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-3 py-8 text-center text-sm text-[color:var(--ds-text-muted)]">
                Chưa có lịch gửi báo cáo. Hãy thêm mới để lưu lịch phát hành cho lãnh đạo.
              </td>
            </tr>
          ) : (
            schedules.map((schedule) => {
              const deliveryState = resolveScheduleDeliveryState(schedule, scheduleAggregateStatus, deliveryRuntime);
              const activeLabel = schedule.active ? "Đang bật" : "Tạm tắt";
              const activeClassName = schedule.active
                ? "bg-[color:var(--ds-success-soft)] text-[color:var(--ds-success-text)]"
                : "bg-[color:var(--ds-surface-muted)] text-[color:var(--ds-text-secondary)]";

              return (
                <tr key={schedule.id} className="border-b border-[color:var(--ds-border-subtle)] last:border-0">
                  <td className="max-w-[16rem] px-3 py-2 align-top">
                    <div className="truncate font-medium text-[color:var(--ds-text-primary)]" title={schedule.name || "Lịch gửi"}>
                      {schedule.name || "Lịch gửi"}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-[color:var(--ds-text-muted)]" title={`Tệp: ${scheduleFormatsLabel(schedule)}`}>
                      Tệp: {scheduleFormatsLabel(schedule)}
                    </div>
                    <div className="truncate text-xs text-[color:var(--ds-text-muted)]" title={`Kênh: ${describeScheduleChannels(schedule.deliveryChannels)}`}>
                      Kênh: {describeScheduleChannels(schedule.deliveryChannels)}
                    </div>
                  </td>
                  <td className="px-3 py-2 align-top text-[color:var(--ds-text-secondary)]">
                    {describeScheduleFrequency(schedule) || "—"}
                  </td>
                  <td className="max-w-[15rem] px-3 py-2 align-top">
                    <span className="block truncate text-[color:var(--ds-text-secondary)]" title={scheduleRecipientsLabel(schedule)}>
                      {scheduleRecipientsLabel(schedule)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-top text-[color:var(--ds-text-secondary)]">
                    {formatScheduleNextRunLabel(schedule.nextRun || "")}
                  </td>
                  <td className="max-w-[17rem] px-3 py-2 align-top">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${activeClassName}`}>
                        {activeLabel}
                      </span>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${deliveryState.toneClassName}`}>
                        {deliveryState.label}
                      </span>
                    </div>
                    <div className="mt-1 line-clamp-2 text-xs leading-5 text-[color:var(--ds-text-muted)]" title={deliveryState.detail}>
                      {deliveryState.detail}
                    </div>
                    {schedule.lastDeliveryAt ? (
                      <div className="text-[11px] leading-4 text-[color:var(--ds-text-muted)]">
                        Lần giao gần nhất: {formatScheduleNextRunLabel(schedule.lastDeliveryAt)}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 align-top text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {onTestSend ? (
                        <button type="button" onClick={() => onTestSend(schedule)} className={EDIT_BUTTON_CLASS}>
                          Gửi thử lịch
                        </button>
                      ) : null}
                      <button type="button" onClick={() => onEdit?.(schedule)} className={EDIT_BUTTON_CLASS}>
                        Sửa
                      </button>
                      <button type="button" onClick={() => onDelete?.(schedule)} className={DELETE_BUTTON_CLASS}>
                        Xoá
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export default ScheduleTable;
