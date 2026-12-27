import React from "react";

import {
  AppDialog,
  AppDialogContent,
  AppDialogDescription,
  AppDialogHeader,
  AppDialogTitle,
} from "@/components/designSystem/primitives.jsx";
import {
  DELIVERY_CHANNEL_OPTIONS,
  SCHEDULE_FORMAT_OPTIONS,
  SCHEDULE_FREQUENCY_OPTIONS,
  WEEKDAY_OPTIONS,
  describeScheduleChannels,
  describeScheduleDataSource,
  describeScheduleFormats,
  describeScheduleFrequency,
  describeScheduleRecipients,
  estimateScheduleNextRun,
  formatScheduleNextRunLabel,
  scheduleUsesEmailChannel,
} from "@/components/reporting/schedule/scheduleUtils.js";

const FIELD_CLASS =
  "rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-3 py-2 text-sm text-[color:var(--ds-text-primary)] shadow-sm focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";
const LABEL_CLASS = "text-xs font-medium text-[color:var(--ds-text-secondary)]";
const SECONDARY_BUTTON_CLASS =
  "rounded border border-[color:var(--ds-border-subtle)] px-3 py-2 text-sm font-medium text-[color:var(--ds-text-secondary)] transition-colors hover:border-[color:var(--ds-border-strong)] hover:text-[color:var(--ds-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]";
const PRIMARY_BUTTON_CLASS =
  "rounded bg-[color:var(--ds-accent)] px-3 py-2 text-sm font-semibold text-[color:var(--ds-text-inverse)] shadow-sm transition-colors hover:bg-[color:var(--ds-accent-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] disabled:cursor-not-allowed disabled:opacity-60";

export function ScheduleFormDialog({
  open = false,
  onOpenChange,
  scheduleDraft = {},
  editingScheduleId = "",
  saving = false,
  onSubmit,
  onFieldChange,
  onToggleFormat,
  onToggleDeliveryChannel,
  onReset,
  nextScheduleRun,
  scheduleAggregateStatus,
  testSendPanel = null,
}) {
  const draftNextRun = estimateScheduleNextRun(scheduleDraft);
  const previewCadence = describeScheduleFrequency(scheduleDraft) || "Chưa chọn chu kỳ gửi";
  const previewFormats = describeScheduleFormats(scheduleDraft?.formats);
  const previewRecipients = scheduleUsesEmailChannel(scheduleDraft)
    ? describeScheduleRecipients(scheduleDraft?.recipientsInput)
    : "Không dùng email";
  const previewChannels = describeScheduleChannels(scheduleDraft?.deliveryChannels);
  const previewDataSource = describeScheduleDataSource(scheduleAggregateStatus);
  const previewNextRunLabel = draftNextRun
    ? formatScheduleNextRunLabel(draftNextRun.toISOString())
    : nextScheduleRun?.nextRun
      ? formatScheduleNextRunLabel(nextScheduleRun.nextRun)
      : "Chưa lên lịch";
  const isEditing = Boolean(editingScheduleId);
  const title = isEditing ? "Chỉnh sửa lịch gửi" : "Tạo lịch gửi";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) {
      return;
    }
    const result = await onSubmit?.(event);
    if (result !== false) {
      onOpenChange?.(false);
    }
  };

  return (
    <AppDialog open={open} onOpenChange={onOpenChange}>
      <AppDialogContent size="xl" className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-h-[85vh]">
        <AppDialogHeader>
          <AppDialogTitle>{title}</AppDialogTitle>
          <AppDialogDescription>
            Thiết lập lịch phát hành Excel/PDF theo tuần hoặc tháng qua email, trung tâm báo cáo hoặc gói tải xuống.
          </AppDialogDescription>
        </AppDialogHeader>

        <form className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4" onSubmit={handleSubmit} aria-label="Biểu mẫu lịch gửi báo cáo KPI">
          <div className="flex flex-col gap-1">
            <label className={LABEL_CLASS} htmlFor="schedule-name">
              Tên lịch gửi
            </label>
            <input
              id="schedule-name"
              type="text"
              value={scheduleDraft.name || ""}
              onChange={(event) => onFieldChange?.("name", event.target.value)}
              placeholder="Báo cáo KPI tuần"
              className={FIELD_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className={LABEL_CLASS} htmlFor="schedule-recipients">
              Email nhận (khi bật kênh email)
            </label>
            <textarea
              id="schedule-recipients"
              rows={2}
              value={scheduleDraft.recipientsInput || ""}
              onChange={(event) => onFieldChange?.("recipientsInput", event.target.value)}
              placeholder="ceo@company.vn, kpi@company.vn"
              className={`${FIELD_CLASS} min-h-[60px]`}
            />
            <span className="text-[11px] text-[color:var(--ds-text-muted)]">
              Có thể bỏ trống nếu chỉ dùng trung tâm báo cáo hoặc gói tải xuống.
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <label className={LABEL_CLASS} htmlFor="schedule-frequency">
              Chu kỳ gửi
            </label>
            <select
              id="schedule-frequency"
              value={scheduleDraft.frequency ?? ""}
              onChange={(event) => onFieldChange?.("frequency", event.target.value)}
              className={FIELD_CLASS}
            >
              {SCHEDULE_FREQUENCY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {scheduleDraft.frequency === "weekly" ? (
              <select
                aria-label="Ngày trong tuần"
                value={scheduleDraft.dayOfWeek ?? ""}
                onChange={(event) => onFieldChange?.("dayOfWeek", Number(event.target.value))}
                className={FIELD_CLASS}
              >
                {WEEKDAY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  aria-label="Ngày trong tháng"
                  type="number"
                  min={1}
                  max={31}
                  value={scheduleDraft.dayOfMonth ?? ""}
                  onChange={(event) => onFieldChange?.("dayOfMonth", Number(event.target.value))}
                  className={`${FIELD_CLASS} w-20 px-2`}
                />
                <span className="text-xs text-[color:var(--ds-text-secondary)]">Ngày trong tháng</span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className={LABEL_CLASS} htmlFor="schedule-time">
              Thời gian gửi
            </label>
            <input
              id="schedule-time"
              type="time"
              value={scheduleDraft.time ?? ""}
              onChange={(event) => onFieldChange?.("time", event.target.value)}
              className={FIELD_CLASS}
            />
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[color:var(--ds-text-secondary)]">
              {SCHEDULE_FORMAT_OPTIONS.map((option) => {
                const checked = Array.isArray(scheduleDraft.formats)
                  ? scheduleDraft.formats.includes(option.value)
                  : option.value === "excel";

                return (
                  <label key={option.value} className="inline-flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleFormat?.(option.value)}
                    />
                    <span>{option.label}</span>
                  </label>
                );
              })}
            </div>
            <label className="mt-1 inline-flex items-center gap-2 text-xs text-[color:var(--ds-text-secondary)]">
              <input
                type="checkbox"
                checked={Boolean(scheduleDraft.active)}
                onChange={(event) => onFieldChange?.("active", event.target.checked)}
              />
              Kích hoạt lịch gửi này
            </label>
          </div>

          <div className="md:col-span-2 xl:col-span-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-[color:var(--ds-text-primary)]">Kênh giao báo cáo</p>
              <p className="text-xs text-[color:var(--ds-text-secondary)]">
                Có thể bật nhiều kênh cùng lúc để vừa phát hành nội bộ, vừa giữ bản báo cáo trong workspace.
              </p>
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {DELIVERY_CHANNEL_OPTIONS.map((option) => {
                const checked = Array.isArray(scheduleDraft.deliveryChannels)
                  ? scheduleDraft.deliveryChannels.includes(option.value)
                  : option.value === "email";

                return (
                  <label
                    key={option.value}
                    className="flex min-h-[92px] cursor-pointer flex-col gap-2 rounded-lg border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] p-3"
                  >
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-[color:var(--ds-text-primary)]">
                      <input
                        type="checkbox"
                        aria-label={option.label}
                        checked={checked}
                        onChange={() => onToggleDeliveryChannel?.(option.value)}
                      />
                      <span>{option.label}</span>
                    </span>
                    <span className="text-xs leading-5 text-[color:var(--ds-text-secondary)]">
                      {option.description}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-2 xl:col-span-4">
            <div className="rounded-lg border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[color:var(--ds-text-primary)]">Xem trước lần gửi kế tiếp</p>
                  <h3 className="text-sm font-semibold text-[color:var(--ds-text-primary)]">
                    {scheduleDraft.name || "Báo cáo KPI tự động"}
                  </h3>
                  <p className="text-xs text-[color:var(--ds-text-secondary)]">{previewCadence}</p>
                </div>

                <span
                  className={`rounded-full px-2 py-1 text-xs font-medium ${
                    scheduleDraft.active
                      ? "bg-[color:var(--ds-success-soft)] text-[color:var(--ds-success-text)]"
                      : "bg-[color:var(--ds-warning-soft)] text-[color:var(--ds-warning-text)]"
                  }`}
                >
                  {scheduleDraft.active ? "Lịch đang bật" : "Lịch đang tạm tắt"}
                </span>
              </div>

              <dl className="mt-3 grid gap-3 text-xs text-[color:var(--ds-text-secondary)] md:grid-cols-2 xl:grid-cols-5">
                <div className="space-y-1">
                  <dt className="font-medium text-[color:var(--ds-text-muted)]">Lần chạy dự kiến</dt>
                  <dd>{previewNextRunLabel}</dd>
                </div>
                <div className="space-y-1">
                  <dt className="font-medium text-[color:var(--ds-text-muted)]">Tệp sẽ gửi</dt>
                  <dd>{previewFormats}</dd>
                </div>
                <div className="space-y-1">
                  <dt className="font-medium text-[color:var(--ds-text-muted)]">Người nhận</dt>
                  <dd>{previewRecipients}</dd>
                </div>
                <div className="space-y-1">
                  <dt className="font-medium text-[color:var(--ds-text-muted)]">Kênh giao</dt>
                  <dd>{previewChannels}</dd>
                </div>
                <div className="space-y-1">
                  <dt className="font-medium text-[color:var(--ds-text-muted)]">Nguồn dữ liệu</dt>
                  <dd>{previewDataSource}</dd>
                </div>
              </dl>
            </div>
          </div>

          {isEditing && testSendPanel ? (
            <div className="md:col-span-2 xl:col-span-4">{testSendPanel}</div>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 md:col-span-2 xl:col-span-4">
            {isEditing ? (
              <button type="button" onClick={onReset} className={SECONDARY_BUTTON_CLASS} disabled={saving}>
                Huỷ chỉnh sửa
              </button>
            ) : null}
            <button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={saving}>
              {saving ? "Đang lưu…" : isEditing ? "Cập nhật lịch gửi" : "Thêm lịch gửi"}
            </button>
          </div>
        </form>
      </AppDialogContent>
    </AppDialog>
  );
}

export default ScheduleFormDialog;
