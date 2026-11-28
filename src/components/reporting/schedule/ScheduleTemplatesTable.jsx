import React from "react";

import { QUICK_RANGE_OPTIONS } from "@/lib/reports.js";
import { formatScheduleDateOnlyLabel } from "@/components/reporting/schedule/scheduleUtils.js";

const ACTION_BUTTON_CLASS =
  "rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs font-medium text-[color:var(--ds-text-secondary)] transition-colors hover:border-[color:var(--ds-border-strong)] hover:text-[color:var(--ds-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] disabled:cursor-not-allowed disabled:opacity-60";
const DELETE_BUTTON_CLASS =
  "rounded border border-[color:var(--ds-destructive)] px-2 py-1 text-xs font-medium text-[color:var(--ds-destructive)] transition-colors hover:bg-[color:var(--ds-destructive-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] disabled:cursor-not-allowed disabled:opacity-60";

function formatTemplateUpdatedAt(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("vi-VN", {
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function describeQuickRange(value) {
  if (value === "custom") {
    return "Khoảng tuỳ chọn";
  }

  return QUICK_RANGE_OPTIONS.find((option) => option.value === value)?.label || String(value || "");
}

function describeTemplateFilters(filters = {}) {
  const parts = [];
  if (filters.quickRange === "custom" && filters.from && filters.to) {
    parts.push(`${formatScheduleDateOnlyLabel(filters.from)} → ${formatScheduleDateOnlyLabel(filters.to)}`);
  } else if (filters.quickRange) {
    parts.push(describeQuickRange(filters.quickRange));
  }
  if (filters.scope === "team") {
    parts.push("Theo tổ đội");
  } else if (filters.scope === "staff") {
    parts.push("Theo nhân viên");
  }
  if (filters.ruleId) {
    parts.push(`Quy tắc ${filters.ruleId}`);
  }
  return parts.length ? parts.join(" • ") : "Cấu hình báo cáo hiện tại";
}

export function ScheduleTemplatesTable({
  templates = [],
  appliedTemplate = null,
  templateBusy = false,
  onApplyTemplate,
  onOverwriteTemplate,
  onRenameTemplate,
  onDeleteTemplate,
}) {
  return (
    <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
      <table aria-label="Bảng mẫu báo cáo" className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-left text-xs text-[color:var(--ds-text-muted)]">
            <th className="px-3 py-2 font-medium">Tên</th>
            <th className="px-3 py-2 font-medium">Cập nhật</th>
            <th className="px-3 py-2 font-medium">Trạng thái</th>
            <th className="px-3 py-2 text-right font-medium">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {templates.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-3 py-8 text-center text-sm text-[color:var(--ds-text-muted)]">
                Chưa có mẫu báo cáo nào. Bấm “Lưu mẫu mới” để lưu cấu hình hiện tại.
              </td>
            </tr>
          ) : (
            templates.map((template) => {
              const isApplied = Boolean(appliedTemplate?.id && appliedTemplate.id === template.id);

              return (
                <tr key={template.id} className="border-b border-[color:var(--ds-border-subtle)] last:border-0">
                  <td className="max-w-[20rem] px-3 py-2 align-top">
                    <div className="truncate font-medium text-[color:var(--ds-text-primary)]" title={template.name}>
                      {template.name}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-[color:var(--ds-text-muted)]" title={describeTemplateFilters(template.filters)}>
                      {describeTemplateFilters(template.filters)}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 align-top text-[color:var(--ds-text-secondary)]">
                    {formatTemplateUpdatedAt(template.updatedAt || template.createdAt)}
                  </td>
                  <td className="px-3 py-2 align-top">
                    {isApplied ? (
                      <span className="inline-flex rounded-full bg-[color:var(--ds-success-soft)] px-2 py-0.5 text-xs font-medium text-[color:var(--ds-success-text)]">
                        Đang dùng
                      </span>
                    ) : (
                      <span className="inline-flex rounded-full bg-[color:var(--ds-surface-muted)] px-2 py-0.5 text-xs font-medium text-[color:var(--ds-text-secondary)]">
                        Chưa dùng
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 align-top text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onApplyTemplate?.(template)}
                        disabled={templateBusy}
                        className={ACTION_BUTTON_CLASS}
                      >
                        Dùng
                      </button>
                      <button
                        type="button"
                        onClick={() => onOverwriteTemplate?.(template)}
                        disabled={templateBusy}
                        className={ACTION_BUTTON_CLASS}
                      >
                        Ghi đè
                      </button>
                      <button
                        type="button"
                        onClick={() => onRenameTemplate?.(template)}
                        disabled={templateBusy}
                        className={ACTION_BUTTON_CLASS}
                      >
                        Đổi tên
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTemplate?.(template)}
                        disabled={templateBusy}
                        className={DELETE_BUTTON_CLASS}
                      >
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

export default ScheduleTemplatesTable;
