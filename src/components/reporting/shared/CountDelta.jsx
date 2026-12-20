import React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const pointFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Số tăng hoặc giảm so với kỳ trước. delta > 0 tăng, < 0 giảm, 0 không đổi.
// null hoặc không phải số thì không hiện gì. Mặc định đơn vị tờ, số nguyên.
export function CountDelta({ delta, unit = "tờ", point = false, compact = false }) {
  if (!Number.isFinite(delta)) return null;

  const unchanged = unit === "điểm" ? "Không đổi số điểm" : "Không đổi số tờ";
  const sizeClass = compact ? "text-[11px] leading-none" : "text-xs";
  const iconSize = compact ? 11 : 14;
  if (delta === 0) {
    return (
      <span aria-label={unchanged} className={`inline-flex shrink-0 items-center ${sizeClass} text-[color:var(--ds-text-muted)]`}>
        —
      </span>
    );
  }

  const up = delta > 0;
  const amount = (point ? pointFormat : intFormat).format(Math.abs(delta));
  return (
    <span
      aria-label={`${up ? "Tăng" : "Giảm"} ${amount} ${unit}`}
      className={`inline-flex shrink-0 items-center font-medium tabular-nums ${sizeClass} ${
        up ? "text-[color:var(--ds-success-text)]" : "text-[color:var(--ds-destructive)]"
      }`}
    >
      {up ? <ChevronUp size={iconSize} aria-hidden="true" /> : <ChevronDown size={iconSize} aria-hidden="true" />}
      {amount}
    </span>
  );
}

export default CountDelta;
