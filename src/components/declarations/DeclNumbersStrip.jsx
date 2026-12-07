import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { STRIP as copy, fillCopy } from "./declarationsCopy.js";

// Dải số đầu trang Tờ khai (design 7.1), mẫu SlipNumbersStrip: bộ chọn kỳ (nút nhãn kỳ + hai mũi
// tên đi theo tháng/quý/năm đang xem; khoảng ngày tự chọn và Mọi thời gian không có mũi tên) chia
// sẻ dòng một với năm con số. Tổng là text; mỗi số > 0 là nút toggle bộ lọc flags (accessible name
// "Lọc: <nhãn>", aria-pressed); số 0 là text thường vì không có gì để lọc.

const FLAG_KEYS = ["noStaff", "noTeam", "stale", "late", "unreviewed"];
// ecus-operator-attribution design 6.2: hai số người làm, ẩn khi bằng 0.
const OPERATOR_FLAG_KEYS = ["mismatch", "pendingMachine"];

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
  picker = null, // nút chọn kỳ (DeclPeriodPicker) — mang nhãn kỳ đang xem
  canShift = true, // tháng/quý/năm có mũi tên; khoảng ngày tự chọn và Mọi thời gian thì không
  prevLabel = "",
  nextLabel = "",
  canGoNext = false,
  onShift = () => {},
  strip = null, // { total, noStaff, noTeam, stale, late, unreviewed } | null khi chưa tải
  activeFlags = [],
  onToggleFlag = () => {},
}) {
  const dash = "—";
  const has = strip !== null;
  const arrowClass =
    "inline-flex h-7 w-7 items-center justify-center rounded-md text-ds-text-secondary transition-colors hover:bg-ds-surface-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring";
  return (
    <div className="flex flex-wrap items-center gap-y-2" data-testid="decl-numbers-strip">
      <div className="flex items-center gap-1 pr-2">
        {canShift ? (
          <button type="button" aria-label={prevLabel} onClick={() => onShift(-1)} className={arrowClass}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        {picker}
        {canShift ? (
          <button
            type="button"
            aria-label={nextLabel}
            disabled={!canGoNext}
            onClick={() => onShift(1)}
            className={cn(arrowClass, "disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent")}
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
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
        {OPERATOR_FLAG_KEYS.filter((flagKey) => has && Number(strip[flagKey] || 0) > 0).map((flagKey) => (
          <StripEntry
            key={flagKey}
            flagKey={flagKey}
            value={Number(strip[flagKey] || 0)}
            active={activeFlags.includes(flagKey)}
            onToggleFlag={onToggleFlag}
          />
        ))}
      </div>
    </div>
  );
}
