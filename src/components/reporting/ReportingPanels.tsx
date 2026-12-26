import React from "react";
import { RefreshCw, SlidersHorizontal } from "lucide-react";

import { DateInput } from "@/components/ui/date-input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { QUICK_RANGE_OPTIONS } from "@/lib/reports.js";
import ReportCopyLinkButton from "@/components/reporting/ReportCopyLinkButton.jsx";
import { rulesHref } from "@/components/reporting/shared/reportLinks.js";
import { formatScheduleNextRunLabel } from "@/components/reporting/schedule/scheduleUtils.js";

// Ngay ISO "yyyy-mm-dd" -> "dd/mm/yyyy" (tach chuoi, khong qua Date de tranh lech mui gio)
function formatDateVi(isoDate?: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ""));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "…";
}

interface ScheduleAggregateStatus {
  available: boolean;
  range?: { from?: string; to?: string };
  generatedAt?: string;
}

interface NextScheduleRun {
  nextRun?: string;
}

interface ReportingControlsPanelProps {
  summaryDeclsText: string;
  reloading?: boolean;
  onReloadData: () => void;
  quickRange: string;
  onQuickRangeChange: (value: string) => void;
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  ruleOptions: { value: string; label: string }[];
  selectedRuleId: string;
  onRuleChange: (value: string) => void;
  selectedRuleVersionLabel?: string;
  ruleComparisonLabel?: string;
  activeRuleMessage?: string;
  nextScheduleRun?: NextScheduleRun | null;
  reportRange?: { from?: string; to?: string };
  scheduleAggregateStatus?: ScheduleAggregateStatus | null;
  // cng-y4hj: 3 nut gop thanh 1 — copy lien ket + cach tinh diem nam trong popover Tuy chon
  getShareHref?: () => string;
  ruleMode?: string;
  rulePeriodsInRange?: number;
  excludedLicenseCodes?: string[];
  scoringExplanation?: string;
}

const compactSelectClass = "rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1.5 text-sm text-[color:var(--ds-text-primary)] shadow-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--ds-accent-ring)] focus:ring-offset-0";
const compactDateClass = "h-[34px] w-36 rounded border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] text-sm text-[color:var(--ds-text-primary)] shadow-sm";

export const ReportingControlsPanel = React.memo(function ReportingControlsPanel({
  summaryDeclsText,
  reloading,
  onReloadData,
  quickRange,
  onQuickRangeChange,
  from,
  to,
  onFromChange,
  onToChange,
  ruleOptions,
  selectedRuleId,
  onRuleChange,
  selectedRuleVersionLabel = "—",
  ruleComparisonLabel = "",
  activeRuleMessage,
  nextScheduleRun,
  reportRange,
  scheduleAggregateStatus,
  getShareHref,
  ruleMode = "single",
  rulePeriodsInRange = 0,
  excludedLicenseCodes = [],
  scoringExplanation = "",
}: ReportingControlsPanelProps) {
  const fromId = React.useId();
  const toId = React.useId();
  const excludedCodes = Array.isArray(excludedLicenseCodes) ? excludedLicenseCodes.filter(Boolean) : [];
  const showRulePeriods = ruleMode === "timeline" && Number(rulePeriodsInRange) > 1;
  return (
    <div role="group" className="flex flex-wrap items-center gap-2 print:hidden" aria-label="Điều khiển báo cáo KPI">
      <label className="flex items-center gap-1.5 text-sm text-[color:var(--ds-text-secondary)]">
        <span className="font-medium">Kỳ</span>
        <select
          className={compactSelectClass}
          value={quickRange}
          onChange={(event) => onQuickRangeChange(event.target.value)}
        >
          {QUICK_RANGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-1.5 text-sm text-[color:var(--ds-text-secondary)]">
        <label htmlFor={fromId}>Từ</label>
        <DateInput
          id={fromId}
          className={compactDateClass}
          value={from}
          onValueChange={onFromChange}
        />
      </div>

      <div className="flex items-center gap-1.5 text-sm text-[color:var(--ds-text-secondary)]">
        <label htmlFor={toId}>Đến</label>
        <DateInput
          id={toId}
          className={compactDateClass}
          value={to}
          onValueChange={onToChange}
          align="end"
        />
      </div>

      <button
        type="button"
        onClick={onReloadData}
        disabled={reloading}
        className="inline-flex items-center gap-1 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1.5 text-sm text-[color:var(--ds-text-primary)] shadow-sm transition-colors hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <RefreshCw size={13} className={reloading ? "animate-spin" : ""} />
        {reloading ? "Đang tải..." : "Tải lại"}
      </button>

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1.5 text-sm text-[color:var(--ds-text-primary)] shadow-sm transition-colors hover:bg-[color:var(--ds-surface-muted)]"
          >
            <SlidersHorizontal size={13} />
            Tùy chọn
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[34rem] max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto">
          <div className="space-y-4">
            {getShareHref ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-3">
                <span className="text-sm text-[color:var(--ds-text-secondary)]">
                  Chia sẻ màn hình này, kèm kỳ báo cáo đang xem
                </span>
                <ReportCopyLinkButton getHref={getShareHref} />
              </div>
            ) : null}

            {/* cng-3eqm: o quy tac gop luon thong tin ky bao cao; mau bao cao da xoa (trang tu nho) */}
            <div className="space-y-2 rounded-xl border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] p-3">
              <label
                htmlFor="report-rule-select"
                className="text-xs font-semibold text-[color:var(--ds-text-secondary)]"
              >
                Bộ quy tắc KPI
              </label>
              <select
                id="report-rule-select"
                value={selectedRuleId}
                onChange={(event) => onRuleChange(event.target.value)}
                className="w-full rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-3 py-2 text-sm text-[color:var(--ds-text-primary)] shadow-sm focus:border-[color:var(--ds-border-strong)] focus:outline-none"
              >
                {ruleOptions.length ? (
                  ruleOptions.map((option) => (
                    <option key={option.value || "__default"} value={option.value}>
                      {option.label}
                    </option>
                  ))
                ) : (
                  <option value="">Chưa có bộ quy tắc</option>
                )}
              </select>
              <div className="text-xs text-[color:var(--ds-text-secondary)]">Phiên bản: {selectedRuleVersionLabel}</div>
              {ruleComparisonLabel ? (
                <div className="rounded-lg border border-dashed border-ds-success/40 bg-ds-success-soft p-2 text-xs text-ds-success-text">
                  Chênh lệch so với bộ đang áp dụng: {ruleComparisonLabel}
                </div>
              ) : activeRuleMessage ? (
                <div className="text-xs text-[color:var(--ds-text-secondary)]">{activeRuleMessage}</div>
              ) : null}

              <div className="border-t border-[color:var(--ds-border-subtle)] pt-2 text-xs text-[color:var(--ds-text-secondary)]">
                <div className="font-medium text-[color:var(--ds-text-primary)]">
                  {summaryDeclsText} • {formatDateVi(reportRange?.from)} → {formatDateVi(reportRange?.to)}
                </div>
                <div className="mt-1">
                  {nextScheduleRun ? (
                    <span className="text-[color:var(--ds-success-text)]">
                      Lịch gửi tiếp theo: {formatScheduleNextRunLabel(nextScheduleRun.nextRun)}
                    </span>
                  ) : (
                    <span className="text-[color:var(--ds-text-muted)]">Chưa thiết lập lịch gửi</span>
                  )}
                </div>
                {scheduleAggregateStatus?.available && scheduleAggregateStatus?.generatedAt ? (
                  <div className="mt-1 text-[color:var(--ds-text-muted)]">
                    Dữ liệu cập nhật: {formatScheduleNextRunLabel(scheduleAggregateStatus.generatedAt)}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] p-3 text-sm text-[color:var(--ds-text-secondary)]">
              <div className="text-xs font-semibold text-[color:var(--ds-text-secondary)]">Cách tính điểm</div>
              {showRulePeriods ? <p>Kỳ này áp dụng {Number(rulePeriodsInRange)} giai đoạn quy tắc</p> : null}
              <p>Mã giấy phép loại trừ: {excludedCodes.length ? excludedCodes.join(", ") : "không có"}</p>
              {scoringExplanation ? <p>{scoringExplanation}</p> : null}
              <a href={rulesHref()} className="inline-block font-medium text-[color:var(--ds-accent)] hover:underline">
                Mở Quy tắc KPI
              </a>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
});
