import React from "react";

import { cn } from "@/lib/utils";
import { CountDelta } from "@/components/reporting/shared/CountDelta.jsx";
import { NUMBERS_LINE as copy, fillCopy } from "./teamRosterCopy.js";
import { metricTip } from "./model/metricTip.js";

// Dải số ngang đầu trang (design 6.1): một dòng có gạch tóc ngăn, không thẻ. Số tháng này
// to hơn để dễ đọc; tháng trước không còn ô riêng mà thành mũi tên cạnh số tháng này.
// Hai mục tháng này là link tới báo cáo theo tổ; "—" khi đang tải hoặc tháng đó lỗi.
// Cần xử lý nằm cuối bên phải, màu cảnh báo khi > 0, ẩn khi bằng 0.

const fmtInt = new Intl.NumberFormat("vi-VN");
const fmtPoint = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const valueText = (value, point) => {
  if (value === null || value === undefined) return copy.loadingDash;
  return point ? fmtPoint.format(value) : fmtInt.format(value);
};

const monthDelta = (current, previous, point) => {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  const raw = current - previous;
  return point ? Math.round(raw * 10) / 10 : raw;
};

function Entry({ label, value, point = false, href = null, previous = null, months = null, unit = "tờ" }) {
  const text = valueText(value, point);
  const delta = months ? monthDelta(value, previous, point) : null;
  const title = months ? metricTip({ months, current: value, previous, point }) : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-4 first:pl-0" title={title}>
      <span className="truncate text-xs text-ds-text-muted">{label}</span>
      <span className="inline-flex items-baseline gap-1">
        {href ? (
          <a href={href} className="text-xl font-semibold tabular-nums text-ds-accent hover:underline underline-offset-2">
            {text}
          </a>
        ) : (
          <span className="text-xl font-semibold tabular-nums text-ds-text-primary">{text}</span>
        )}
        {months ? <CountDelta delta={delta} unit={unit} point={point} compact /> : null}
      </span>
    </div>
  );
}

export default function TeamNumbersStrip({ teamCount = 0, totals, months, attentionCount = 0, onOpenAttention = () => {} }) {
  const entries = [
    { key: "teams", label: copy.teams, value: teamCount },
    { key: "members", label: copy.members, value: totals.memberCount },
    ...(totals.managerCount > 0 ? [{ key: "managers", label: copy.managers, value: totals.managerCount }] : []),
    { key: "mst", label: copy.mstHeld, value: totals.mst },
    {
      key: "declsCur",
      label: fillCopy(copy.declsCur, { m: months.cur }),
      value: totals.decls,
      previous: totals.prevDecls,
      href: "?tab=reports&view=teams",
      months,
      unit: "tờ",
    },
    {
      key: "kpiCur",
      label: fillCopy(copy.kpiCur, { m: months.cur }),
      value: totals.kpi,
      previous: totals.prevKpi,
      point: true,
      href: "?tab=reports&view=teams",
      months,
      unit: "điểm",
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-y-2 border-y border-ds-border-subtle py-2" data-testid="team-numbers-strip">
      <div className="flex min-w-0 flex-1 flex-wrap items-center divide-x divide-ds-border-subtle">
        {entries.map((entry) => (
          <Entry
            key={entry.key}
            label={entry.label}
            value={entry.value}
            point={entry.point}
            href={entry.href}
            previous={entry.previous}
            months={entry.months}
            unit={entry.unit}
          />
        ))}
      </div>
      {attentionCount > 0 ? (
        <button
          type="button"
          onClick={onOpenAttention}
          className={cn(
            "ml-auto shrink-0 rounded-md px-2 py-1 text-sm font-medium text-ds-warning-text",
            "transition-colors hover:bg-ds-warning-soft focus-visible:outline-2 focus-visible:outline-ds-accent-ring",
          )}
        >
          {copy.attention} ({attentionCount})
        </button>
      ) : null}
    </div>
  );
}
