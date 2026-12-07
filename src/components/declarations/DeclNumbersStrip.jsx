import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { PERIOD, STRIP as copy, fillCopy } from "./declarationsCopy.js";

// Dải số đầu trang Tờ khai (design 7.1), mẫu SlipNumbersStrip: stepper tháng chia sẻ dòng một
// với năm con số. Tổng là text; mỗi số > 0 là nút toggle bộ lọc flags (accessible name
// "Lọc: <nhãn>", aria-pressed); số 0 là text thường vì không có gì để lọc.

const FLAG_KEYS = ["noStaff", "noTeam", "stale", "late", "unreviewed"];

// Template copy dạng "<n> chưa gán nhân viên" — nhãn là phần sau "<n> ".
const labelOf = (key) => copy[key].replace(/^<n>\s*/, "");

const fmtInt = (n) => Number(n || 0).toLocaleString("vi-VN");

function StripEntry({ flagKey, value, active, onToggleFlag }) {
  const label = labelOf(flagKey);
  const className = cn(
    "inline-flex min-h-7 items-baseline gap-1 whitespace-nowrap px-3 py-1 text-left",
    value > 0 && "rounded-sm transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring",
    active && "bg-ds-accent-surface shadow-[inset_0_-2px_0] shadow-ds-accent",
  );
  const inner = (
    <>
      <span className="text-base font-semibold tabular-nums text-ds-text-primary">{fmtInt(value)}</span>
      <span className="text-xs text-ds-text-muted">{label}</span>
    </>
  );
  if (value > 0) {
    return (
      <button
        type="button"
        aria-pressed={active}
        aria-label={fillCopy(copy.filterAria, { label })}
        onClick={() => onToggleFlag(flagKey)}
        className={className}
      >
        {inner}
      </button>
    );
  }
  return <div className={className}>{inner}</div>;
}

export default function DeclNumbersStrip({
  monthLabel = "", // "Tháng 12/2026" đã format
  canGoNext = false,
  onShiftMonth = () => {},
  strip = null, // { total, noStaff, noTeam, stale, late, unreviewed } | null khi chưa tải
  activeFlags = [],
  onToggleFlag = () => {},
}) {
  const dash = "—";
  const has = strip !== null;
  return (
    <div className="flex flex-wrap items-center gap-y-2" data-testid="decl-numbers-strip">
      <div className="flex items-center gap-1 pr-2">
        <button
          type="button"
          aria-label={PERIOD.prevMonth}
          onClick={() => onShiftMonth(-1)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ds-text-secondary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <span className="min-w-28 text-center text-sm font-semibold text-ds-text-primary">{monthLabel || dash}</span>
        <button
          type="button"
          aria-label={PERIOD.nextMonth}
          disabled={!canGoNext}
          onClick={() => onShiftMonth(1)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-ds-text-secondary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="flex flex-wrap items-center divide-x divide-ds-border-subtle">
        <div className="inline-flex min-h-7 items-baseline gap-1 whitespace-nowrap px-3 py-1 first:pl-0">
          <span className="text-base font-semibold tabular-nums text-ds-text-primary">
            {has ? fmtInt(strip.total) : dash}
          </span>
          <span className="text-xs text-ds-text-muted">{copy.total.replace(/^<n>\s*/, "")}</span>
        </div>
        {FLAG_KEYS.map((flagKey) => (
          <StripEntry
            key={flagKey}
            flagKey={flagKey}
            value={has ? Number(strip[flagKey] || 0) : 0}
            active={activeFlags.includes(flagKey)}
            onToggleFlag={onToggleFlag}
          />
        ))}
      </div>
    </div>
  );
}
