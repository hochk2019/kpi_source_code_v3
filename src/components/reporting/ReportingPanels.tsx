import React from "react";
import { RefreshCw, SlidersHorizontal } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { QUICK_RANGE_OPTIONS } from "@/lib/reports.js";
import ReportingTemplateControls from "@/components/reporting/ReportingTemplateControls.jsx";
import { formatScheduleNextRunLabel } from "@/components/reporting/schedule/scheduleUtils.js";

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
  selectedRuleName?: string;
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
  ruleApply?: string;
  scheduleAggregateStatus?: ScheduleAggregateStatus | null;
  templates?: unknown[];
  selectedTemplateId?: string;
  appliedTemplate?: unknown;
  appliedTemplateUpdatedAt?: string;
  templateBusy?: boolean;
  templateSaving?: boolean;
  onSelectTemplate?: (id: string) => void;
  onApplySelectedTemplate?: () => void;
  onSaveTemplateAsNew?: () => void;
  onOverwriteSelectedTemplate?: () => void;
  onDeleteSelectedTemplate?: () => void;
  onRefreshTemplates?: () => void;
}

const compactSelectClass = "rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1.5 text-sm text-[color:var(--ds-text-primary)] shadow-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--ds-accent-ring)] focus:ring-offset-0";
const compactDateClass = compactSelectClass;

export const ReportingControlsPanel = React.memo(function ReportingControlsPanel({
  summaryDeclsText,
  selectedRuleName,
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
  ruleApply,
  scheduleAggregateStatus,
  templates = [],
  selectedTemplateId = "",
  appliedTemplate = null,
  appliedTemplateUpdatedAt = "",
  templateBusy = false,
  templateSaving = false,
  onSelectTemplate,
  onApplySelectedTemplate,
  onSaveTemplateAsNew,
  onOverwriteSelectedTemplate,
  onDeleteSelectedTemplate,
  onRefreshTemplates,
}: ReportingControlsPanelProps) {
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

      <label className="flex items-center gap-1.5 text-sm text-[color:var(--ds-text-secondary)]">
        <span>Từ</span>
        <input
          type="date"
          className={compactDateClass}
          value={from}
          onChange={(event) => onFromChange(event.target.value)}
        />
      </label>

      <label className="flex items-center gap-1.5 text-sm text-[color:var(--ds-text-secondary)]">
        <span>Đến</span>
        <input
          type="date"
          className={compactDateClass}
          value={to}
          onChange={(event) => onToChange(event.target.value)}
        />
      </label>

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
            Tuỳ chọn
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[34rem] max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto">
          <div className="space-y-4">
            <ReportingTemplateControls
              templates={templates}
              selectedTemplateId={selectedTemplateId}
              appliedTemplate={appliedTemplate}
              appliedTemplateUpdatedAt={appliedTemplateUpdatedAt}
              templateBusy={templateBusy}
              templateSaving={templateSaving}
              onSelectTemplate={onSelectTemplate}
              onApplySelectedTemplate={onApplySelectedTemplate}
              onSaveTemplateAsNew={onSaveTemplateAsNew}
              onOverwriteSelectedTemplate={onOverwriteSelectedTemplate}
              onDeleteSelectedTemplate={onDeleteSelectedTemplate}
              onRefreshTemplates={onRefreshTemplates}
            />

            <div className="space-y-2 rounded-xl border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] p-3">
              <label
                htmlFor="report-rule-select"
                className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)]"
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
                <div className="rounded-lg border border-dashed border-[color:var(--ds-success-border)] bg-[color:var(--ds-success-bg)] p-2 text-xs text-[color:var(--ds-success-text)]">
                  Chênh lệch so với bộ đang áp dụng: {ruleComparisonLabel}
                </div>
              ) : (
                <div className="text-xs text-[color:var(--ds-text-secondary)]">{activeRuleMessage}</div>
              )}
            </div>

            <div className="rounded-xl border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-3 text-sm text-[color:var(--ds-text-secondary)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase text-[color:var(--ds-text-muted)]">Thông tin báo cáo</span>
                {nextScheduleRun ? (
                  <span className="text-xs font-medium text-[color:var(--ds-success-text)]">
                    Lịch gửi tiếp theo: {formatScheduleNextRunLabel(nextScheduleRun.nextRun)}
                  </span>
                ) : (
                  <span className="text-xs text-[color:var(--ds-text-muted)]">Chưa thiết lập lịch gửi</span>
                )}
              </div>

              <div className="mt-2 text-base font-semibold text-[color:var(--ds-text-primary)]">{summaryDeclsText}</div>
              <div className="mt-1 text-xs text-[color:var(--ds-text-secondary)]">
                Quy tắc đang áp dụng: {selectedRuleName || "Chưa có bộ quy tắc KPI"}
              </div>
              <div className="mt-1 text-xs text-[color:var(--ds-text-secondary)]">
                Khoảng: {reportRange?.from || "…"} → {reportRange?.to || "…"}
              </div>
              <div className="mt-1 text-xs text-[color:var(--ds-text-secondary)]">{ruleApply}</div>
              <div className="mt-1 text-xs text-[color:var(--ds-text-secondary)]">
                {scheduleAggregateStatus?.available
                  ? `Tổng hợp tháng mặc định: ${scheduleAggregateStatus?.range?.from || "…"} → ${
                      scheduleAggregateStatus?.range?.to || "…"
                    }`
                  : "Tổng hợp tháng mặc định: chưa sẵn sàng"}
              </div>
              {scheduleAggregateStatus?.available && scheduleAggregateStatus?.generatedAt ? (
                <div className="mt-1 text-xs text-[color:var(--ds-text-muted)]">
                  Cập nhật read model: {formatScheduleNextRunLabel(scheduleAggregateStatus.generatedAt)}
                </div>
              ) : null}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
});
