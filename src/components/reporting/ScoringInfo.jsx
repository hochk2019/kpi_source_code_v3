import React from "react";
import { Info } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { rulesHref } from "@/components/reporting/shared/reportLinks.js";

/**
 * Nút "Cách tính điểm" (spec report-page-upgrade design mục 11): thay khối ghi chú cuối trang Tổng quan.
 */
export function ScoringInfo({
  ruleName = "",
  ruleVersion = "",
  ruleMode = "single",
  rulePeriodsInRange = 0,
  excludedCodes = [],
  explanation = "",
}) {
  const codes = Array.isArray(excludedCodes) ? excludedCodes.filter(Boolean) : [];
  const ruleLabel = [ruleName, ruleVersion].filter(Boolean).join(" ");
  const showPeriods = ruleMode === "timeline" && Number(rulePeriodsInRange) > 1;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border border-[color:var(--ds-border-subtle)] px-2.5 text-sm font-medium text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]"
        >
          <Info size={14} aria-hidden="true" />
          Cách tính điểm
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-1.5 text-sm text-[color:var(--ds-text-secondary)]">
        {ruleLabel ? <p className="font-medium text-[color:var(--ds-text-primary)]">Bộ quy tắc: {ruleLabel}</p> : null}
        {showPeriods ? <p>Kỳ này áp dụng {Number(rulePeriodsInRange)} giai đoạn quy tắc</p> : null}
        <p>Mã giấy phép loại trừ: {codes.length ? codes.join(", ") : "không có"}</p>
        {explanation ? <p>{explanation}</p> : null}
        <a href={rulesHref()} className="inline-block font-medium text-[color:var(--ds-accent)] hover:underline">
          Mở Quy tắc KPI
        </a>
      </PopoverContent>
    </Popover>
  );
}

export default ScoringInfo;
