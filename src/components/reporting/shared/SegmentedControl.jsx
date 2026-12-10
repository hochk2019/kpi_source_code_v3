import React from "react";
import { cn } from "@/lib/utils";

// Nhóm nút chuyển chế độ dùng chung của trang Báo cáo KPI (spec report-page-upgrade design mục 4).
// Nút đang chọn khác nút còn lại bằng nền và độ đậm, không dùng màu nhấn.
export function SegmentedControl({ label, options = [], value, onChange, className = "" }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex max-w-full flex-wrap rounded-[6px] border border-[color:var(--ds-border-subtle)] p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange?.(option.value)}
            className={cn(
              "min-h-[44px] whitespace-nowrap rounded-[4px] px-2.5 text-xs [touch-action:manipulation] active:scale-[0.97] [@media(pointer:fine)]:min-h-[28px]",
              "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[color:var(--ds-accent-ring)]",
              active
                ? "bg-[color:var(--ds-surface-muted)] font-semibold text-[color:var(--ds-text-primary)]"
                : "font-medium text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default SegmentedControl;
