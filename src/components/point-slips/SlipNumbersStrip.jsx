import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { formatPoints, monthLabel } from "./model/slipView.js";
import { STRIP as copy, fillCopy } from "./pointSlipsCopy.js";

// Dải số ngang đầu trang (design 5.2), mẫu TeamNumbersStrip: stepper tháng, năm con số, link
// báo cáo cuối phải. "Chờ duyệt" là button bật/tắt lọc pending; Tháng sau khóa ở tháng hiện tại.

function Entry({ label, children, tone = null }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-4 first:pl-0">
      <span className="truncate text-xs text-ds-text-muted">{label}</span>
      <span
        className={cn(
          "text-base font-semibold tabular-nums",
          tone === "warning" ? "text-ds-warning-text" : tone === "destructive" ? "text-ds-destructive-text" : "text-ds-text-primary",
        )}
      >
        {children}
      </span>
    </div>
  );
}

export default function SlipNumbersStrip({
  month = "",
  isCurrentMonth = false,
  onShiftMonth = () => {},
  numbers = { total: 0, pending: 0, plus: 0, minus: 0, net: 0 },
  pendingActive = false,
  onTogglePending = () => {},
  reportHref = "?tab=reports",
}) {
  const dash = copy.loadingDash;
  const has = numbers !== null;
  return (
    <div className="flex flex-wrap items-center gap-y-2" data-testid="slip-numbers-strip">
      <div className="flex items-center gap-1 pr-2">
        <button
          type="button"
          aria-label={copy.prevMonth}
          onClick={() => onShiftMonth(-1)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ds-text-secondary transition-colors hover:bg-ds-surface-hover focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <span className="min-w-28 text-center text-sm font-semibold text-ds-text-primary">{month ? monthLabel(month) : dash}</span>
        <button
          type="button"
          aria-label={copy.nextMonth}
          disabled={isCurrentMonth}
          onClick={() => onShiftMonth(1)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ds-text-secondary transition-colors hover:bg-ds-surface-hover focus-visible:outline-2 focus-visible:outline-ds-accent-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center divide-x divide-ds-border-subtle">
        <Entry label={copy.slipsInMonth}>{has ? numbers.total : dash}</Entry>
        <div className="flex min-w-0 flex-col gap-0.5 px-4">
          <span className="truncate text-xs text-ds-text-muted">{copy.pending}</span>
          <button
            type="button"
            aria-pressed={pendingActive}
            aria-label={fillCopy(copy.pendingFilterAria, { n: has ? numbers.pending : 0 })}
            onClick={onTogglePending}
            className={cn(
              "self-start rounded-sm text-left text-base font-semibold tabular-nums text-ds-warning-text",
              "transition-colors hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring",
              pendingActive && "underline",
            )}
          >
            {has ? numbers.pending : dash}
          </button>
        </div>
        <Entry label={copy.plusApproved}>{has ? formatPoints(numbers.plus) : dash}</Entry>
        <Entry label={copy.minusApproved} tone="destructive">
          {has ? formatPoints(numbers.minus) : dash}
        </Entry>
        <Entry label={copy.net}>{has ? formatPoints(numbers.net) : dash}</Entry>
      </div>
      <a
        href={reportHref}
        className="ml-auto shrink-0 text-sm font-medium text-ds-accent hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
      >
        {copy.reportLink}
      </a>
    </div>
  );
}
