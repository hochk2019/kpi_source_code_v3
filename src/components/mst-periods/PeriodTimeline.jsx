import React from "react";

import { cn } from "@/lib/utils";
import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";
import { rangeText } from "./model/periodDisplay.js";

const copy = MST_PERIODS_COPY;
const EMPTY_MARK = copy.panel.periodLines.empty;
const FAR_FUTURE = "9999-12-31";
const FAR_PAST = "0000-00-00";

// TODO(D4/D5): các nút giai đoạn đang disabled ở D3; dialog ghi sẽ được nối ở task sau.
function PeriodAction({ children }) {
  return (
    <button
      type="button"
      disabled
      className="text-left text-sm font-medium text-ds-text-secondary opacity-60"
    >
      {children}
    </button>
  );
}

const personLine = (template, value) => fillCopyTemplate(template, { name: value || EMPTY_MARK });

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

function PeriodBlock({ period, canEdit }) {
  const declarations = period.declarations ?? { total: 0, unassigned: 0 };
  const isOpenEnded = !period.effective_to;

  return (
    <li data-testid="mst-period-block" className="relative">
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-[7px] -left-[22px] h-2.5 w-2.5 rounded-full",
          isOpenEnded ? "bg-ds-success" : "bg-ds-border-strong",
        )}
      />
      <div className="text-sm font-semibold text-ds-text-primary">{rangeText(period)}</div>
      <div className="mt-1 space-y-0.5 text-sm leading-5 text-ds-text-secondary">
        <div>{personLine(copy.panel.periodLines.importPerson, period.person_import)}</div>
        <div>{personLine(copy.panel.periodLines.exportPerson, period.person_export)}</div>
        <div>{fillCopyTemplate(copy.panel.periodLines.team, { team: period.team || EMPTY_MARK })}</div>
        <div className="tabular-nums">
          {fillCopyTemplate(copy.panel.periodLines.declarations, { n: Number(declarations.total) || 0 })}
        </div>
        {declarations.unassigned > 0 ? (
          <div className="tabular-nums text-ds-warning-text">
            {fillCopyTemplate(copy.panel.periodLines.unassigned, { n: declarations.unassigned })}
          </div>
        ) : null}
      </div>
      {canEdit ? (
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
          <PeriodAction>{copy.panel.actions.edit}</PeriodAction>
          {isOpenEnded ? <PeriodAction>{copy.panel.actions.end}</PeriodAction> : null}
          <PeriodAction>{copy.panel.actions.delete}</PeriodAction>
        </div>
      ) : null}
    </li>
  );
}

function GapItem({ gap }) {
  return (
    <li className="relative">
      <span
        aria-hidden="true"
        className="absolute top-[7px] -left-[21px] h-2 w-2 rounded-full border-2 border-ds-warning bg-ds-surface-overlay"
      />
      <p className="text-sm leading-5 text-ds-warning-text">
        {fillCopyTemplate(copy.panel.gap, {
          range: gapRangeText(gap),
          n: Number(gap.declarations) || 0,
        })}
      </p>
    </li>
  );
}

export default function PeriodTimeline({ periods = [], gaps = [], canEdit = true }) {
  const items = buildTimelineItems(
    Array.isArray(periods) ? periods : [],
    Array.isArray(gaps) ? gaps : [],
  );

  return (
    <ol className="mt-2 ml-1.5 flex flex-col gap-3 border-l-2 border-ds-border-strong pl-4">
      {items.map((item) =>
        item.type === "period" ? (
          <PeriodBlock
            key={`period-${item.period.effective_from}-${item.period.effective_to}-${item.index}`}
            period={item.period}
            canEdit={canEdit}
          />
        ) : (
          <GapItem key={`gap-${item.gap.from}-${item.gap.to}-${item.index}`} gap={item.gap} />
        ),
      )}
    </ol>
  );
}
