import React, { useId } from "react";

import { CountDelta } from "@/components/reporting/shared/CountDelta.jsx";
import { RankMove } from "@/components/reporting/shared/RankMove.jsx";
import { ReportTooltipBox } from "@/components/reporting/shared/ReportTooltip.jsx";

// RankedList — danh sách xếp hạng dùng chung cho view Tổng quan (spec ui-refresh-2026 task 2.4, design 5):
// mỗi dòng gồm số thứ hạng, tên (+ phụ đề tuỳ chọn), giá trị căn phải (tabular numerals)
// và thanh bar 4px tỷ lệ theo giá trị cao nhất.
// Dòng là <button> khi có onSelect; tooltip (render prop) hiện khi hover/focus qua CSS,
// dùng chung nền tối 13px của ReportTooltipBox.
// row.move (số | null) hiện mũi tên lên/xuống hạng. row.delta (số) hiện số tờ tăng/giảm.
// `compact` (report-page-upgrade 6.2, chế độ Tự động của
// "Nhân viên dẫn đầu"): mỗi dòng cao đúng 32px, một hàng chữ, bỏ phụ đề — chiều cao do CSS quyết định.

function RowChange({ row }) {
  if (Number.isFinite(row.delta)) return <CountDelta delta={row.delta} />;
  return <RankMove move={row.move} />;
}

function barWidth(row, maxValue) {
  return maxValue > 0 ? Math.max(0, Math.min(100, (Number(row.value) / maxValue) * 100)) : 0;
}

function RowTooltip({ tooltip, tooltipId }) {
  if (!tooltip) return null;
  return (
    <span
      role="tooltip"
      id={tooltipId}
      className="pointer-events-none absolute left-6 top-full z-30 mt-1 hidden group-hover:block group-focus-within:block motion-safe:transition-opacity"
    >
      <ReportTooltipBox title={tooltip.title} lines={tooltip.lines} />
    </span>
  );
}

function RankedRow({ row, index, maxValue, onSelect, renderTooltip, compact }) {
  const tooltipId = useId();
  const widthPct = barWidth(row, maxValue);
  const tooltip = renderTooltip ? renderTooltip(row) : null;

  const badge = row.badge ? (
    <span className="ml-1.5 inline-flex shrink-0 items-center rounded-full bg-[color:var(--ds-surface-muted)] px-1.5 text-[10px] font-semibold leading-4 text-[color:var(--ds-accent)]">
      {row.badge}
    </span>
  ) : null;

  const inner = compact ? (
    <>
      <span
        className="w-5 shrink-0 text-right text-xs text-[color:var(--ds-text-muted)]"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {index + 1}
      </span>
      <span data-testid="ranked-row-name" className="min-w-0 flex-1 truncate text-[13px] font-medium text-[color:var(--ds-text-primary)]">
        {row.name}
        {badge}
      </span>
      <RowChange row={row} />
      <span
        className="shrink-0 text-[13px] font-semibold text-[color:var(--ds-text-primary)]"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {row.valueText}
      </span>
      <span aria-hidden="true" className="absolute inset-x-2 bottom-0.5 left-9 block h-[2px] rounded-full bg-[color:var(--ds-surface-muted)]">
        <span
          data-testid="ranked-bar-fill"
          className="block h-[2px] rounded-full bg-[color:var(--ds-chart-1)]"
          style={{ width: "100%", transform: `scaleX(${widthPct / 100})`, transformOrigin: "left center", transition: "transform 400ms var(--ds-ease-out)" }}
        />
      </span>
      <RowTooltip tooltip={tooltip} tooltipId={tooltipId} />
    </>
  ) : (
    <>
      <span className="flex min-w-0 flex-1 items-start gap-2.5">
        <span
          className="mt-0.5 w-5 shrink-0 text-right text-xs leading-5 text-[color:var(--ds-text-muted)]"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span data-testid="ranked-row-name" className="truncate text-[13px] font-medium leading-5 text-[color:var(--ds-text-primary)]">
              {row.name}
              {badge}
            </span>
            <span className="flex shrink-0 items-baseline gap-1.5">
              <RowChange row={row} />
              <span
                className="text-[13px] font-semibold leading-5 text-[color:var(--ds-text-primary)]"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {row.valueText}
              </span>
            </span>
          </span>
          {row.secondary ? (
            <span className="mt-0.5 block truncate text-xs leading-4 text-[color:var(--ds-text-muted)]">{row.secondary}</span>
          ) : null}
          <span className="mt-1 block h-1 rounded-full bg-[color:var(--ds-surface-muted)]" aria-hidden="true">
            <span
              data-testid="ranked-bar-fill"
              className="block h-1 rounded-full bg-[color:var(--ds-chart-1)]"
              style={{ width: "100%", transform: `scaleX(${widthPct / 100})`, transformOrigin: "left center", transition: "transform 400ms var(--ds-ease-out)" }}
            />
          </span>
        </span>
      </span>
      <RowTooltip tooltip={tooltip} tooltipId={tooltipId} />
    </>
  );

  const rowClass = compact
    ? "group relative flex h-8 w-full flex-none items-center gap-2 rounded-[6px] px-2 text-left"
    : "group relative flex w-full items-start px-2 py-1.5 text-left rounded-[6px] min-h-[24px]";
  const itemClass = compact ? "h-8 w-full flex-none" : undefined;

  if (onSelect) {
    return (
      <li className={itemClass}>
        <button
          type="button"
          className={`${rowClass} cursor-pointer hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring)]`}
          onClick={() => onSelect(row)}
          aria-describedby={tooltip ? tooltipId : undefined}
        >
          {inner}
        </button>
      </li>
    );
  }
  return (
    <li
      className={`${rowClass}`}
      tabIndex={tooltip ? 0 : undefined}
      aria-describedby={tooltip ? tooltipId : undefined}
    >
      {inner}
    </li>
  );
}

export function RankedList({
  rows = [],
  onSelect,
  renderTooltip,
  emptyMessage = "Chưa có dữ liệu",
  barColor,
  compact = false,
  className = "",
}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">{emptyMessage}</p>;
  }
  const maxValue = Math.max(0, ...rows.map((row) => Number(row.value) || 0));
  return (
    <ul className={`flex flex-col ${className}`.trim()} style={barColor ? { "--ds-chart-1": barColor } : undefined}>
      {rows.map((row, index) => (
        <RankedRow
          key={row.key ?? index}
          row={row}
          index={index}
          maxValue={maxValue}
          onSelect={onSelect}
          renderTooltip={renderTooltip}
          compact={compact}
        />
      ))}
    </ul>
  );
}
