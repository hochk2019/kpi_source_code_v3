import React from "react";

import { isoToDisplayDate } from "@/components/ui/date-input.utils";
import { cn } from "@/lib/utils";
import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";
import { isPeriodRunningOn, rangeText } from "./model/periodDisplay.js";

const copy = MST_PERIODS_COPY;
const EMPTY_MARK = copy.panel.periodLines.empty;
const FAR_FUTURE = "9999-12-31";
const FAR_PAST = "0000-00-00";

function PeriodAction({ children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-8 text-left text-sm font-medium text-ds-text-secondary hover:text-ds-text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring pointer-coarse:min-h-11"
    >
      {children}
    </button>
  );
}

const gapRangeText = (gap) => rangeText({ effective_from: gap?.from ?? "", effective_to: gap?.to ?? "" });

// Server đã trả periods mới nhất trước và gaps đã tính. Hàm này chỉ xen các gap vào đúng vị trí
// thời gian để vẽ timeline; không sort và không tự phát hiện lại khoảng trống.
function buildTimelineItems(periods, gaps) {
  const items = [];
  const pendingGaps = gaps.map((gap, index) => ({ type: "gap", gap, index, emitted: false }));
  const gapPosition = (item) => item.gap.to || FAR_FUTURE;

  periods.forEach((period, index) => {
    const periodPosition = period.effective_from || FAR_PAST;
    for (const item of pendingGaps) {
      if (!item.emitted && gapPosition(item) >= periodPosition) {
        items.push(item);
        item.emitted = true;
      }
    }
    items.push({ type: "period", period, index });
  });

  for (const item of pendingGaps) {
    if (!item.emitted) items.push(item);
  }
  return items;
}

function PeriodBlock({ period, today, canEdit, onEditPeriod, onEndPeriod, onDeletePeriod }) {
  const declarations = period.declarations ?? { total: 0, unassigned: 0 };
  const isOpenEnded = !period.effective_to;
  const active = isPeriodRunningOn(period, today) && Boolean(period.person_import || period.person_export);
  const upcoming = Boolean(today && period.effective_from > today);
  const range = upcoming && isOpenEnded ? `Từ ${isoToDisplayDate(period.effective_from)}` : rangeText(period);

  return (
    <li data-testid="mst-period-block" className={cn(
      "rounded-lg border px-3 py-2.5",
      active ? "border-ds-accent-strong/30 bg-ds-surface-muted" : "border-ds-border-subtle bg-ds-surface-card",
    )}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-sm font-semibold tabular-nums text-ds-text-primary">{range}</span>
        {active && <span className="text-xs font-medium text-ds-accent-strong">Đang áp dụng</span>}
        {upcoming && <span className="text-xs font-medium text-ds-warning-text">Chờ hiệu lực</span>}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <div className="min-w-0">
          <dt className="text-xs text-ds-text-secondary">Phụ trách nhập</dt>
          <dd className="break-words font-medium text-ds-text-primary">{period.person_import || EMPTY_MARK}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-ds-text-secondary">Phụ trách xuất</dt>
          <dd className="break-words font-medium text-ds-text-primary">{period.person_export || EMPTY_MARK}</dd>
        </div>
      </dl>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-ds-text-secondary">
        <span>{period.team || "Chưa có tổ"}</span>
        <span>{fillCopyTemplate(copy.panel.periodLines.declarations, { n: Number(declarations.total) || 0 })}</span>
        {declarations.unassigned > 0 ? (
          <span className="text-ds-warning-text">
            {fillCopyTemplate(copy.panel.periodLines.unassigned, { n: declarations.unassigned })}
          </span>
        ) : null}
      </div>
      {canEdit ? (
        <div className="mt-2 flex flex-wrap gap-x-3 border-t border-ds-border-subtle pt-0.5">
          <PeriodAction onClick={() => onEditPeriod?.(period)}>{copy.panel.actions.edit}</PeriodAction>
          {isOpenEnded ? (
            <PeriodAction onClick={() => onEndPeriod?.(period)}>{copy.panel.actions.end}</PeriodAction>
          ) : null}
          <PeriodAction onClick={() => onDeletePeriod?.(period)}>{copy.panel.actions.delete}</PeriodAction>
        </div>
      ) : null}
    </li>
  );
}

function GapItem({ gap }) {
  return (
    <li className="rounded-lg border border-ds-warning/40 bg-ds-warning-soft px-3 py-2">
      <p className="text-sm leading-5 text-ds-warning-text">
        {fillCopyTemplate(copy.panel.gap, {
          range: gapRangeText(gap),
          n: Number(gap.declarations) || 0,
        })}
      </p>
    </li>
  );
}

export default function PeriodTimeline({
  periods = [],
  gaps = [],
  today,
  canEdit = true,
  onEditPeriod,
  onEndPeriod,
  onDeletePeriod,
}) {
  const items = buildTimelineItems(
    Array.isArray(periods) ? periods : [],
    Array.isArray(gaps) ? gaps : [],
  );

  return (
    <ol className="mt-3 grid gap-2">
      {items.map((item) =>
        item.type === "period" ? (
          <PeriodBlock
            key={`period-${item.period.effective_from}-${item.period.effective_to}-${item.index}`}
            period={item.period}
            today={today}
            canEdit={canEdit}
            onEditPeriod={onEditPeriod}
            onEndPeriod={onEndPeriod}
            onDeletePeriod={onDeletePeriod}
          />
        ) : (
          <GapItem key={`gap-${item.gap.from}-${item.gap.to}-${item.index}`} gap={item.gap} />
        ),
      )}
    </ol>
  );
}
