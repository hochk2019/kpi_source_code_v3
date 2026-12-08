import React from "react";

import { cn } from "@/lib/utils";
import { NUMBERS_LINE as copy, fillCopy } from "./teamRosterCopy.js";

// Dải số ngang đầu trang (design 6.1): một dòng có gạch tóc ngăn, không thẻ. Hai mục của tháng
// này là link tới báo cáo theo tổ; "—" khi đang tải hoặc tháng đó lỗi. Cần xử lý nằm cuối
// bên phải, màu cảnh báo khi > 0, ẩn khi bằng 0.

const fmtInt = new Intl.NumberFormat("vi-VN");
const fmtPoint = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const valueText = (value, point) => {
  if (value === null || value === undefined) return copy.loadingDash;
  return point ? fmtPoint.format(value) : fmtInt.format(value);
};

function Entry({ label, value, point = false, href = null }) {
  const text = valueText(value, point);
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-4 first:pl-0">
      <span className="truncate text-xs text-ds-text-muted">{label}</span>
      {href ? (
        <a href={href} className="text-base font-semibold tabular-nums text-ds-accent hover:underline underline-offset-2">
          {text}
        </a>
      ) : (
        <span className="text-base font-semibold tabular-nums text-ds-text-primary">{text}</span>
      )}
    </div>
  );
}

export default function TeamNumbersStrip({ teamCount = 0, totals, months, attentionCount = 0, onOpenAttention = () => {} }) {
  const entries = [
    { key: "teams", label: copy.teams, value: teamCount },
    { key: "members", label: copy.members, value: totals.memberCount },
    ...(totals.managerCount > 0 ? [{ key: "managers", label: copy.managers, value: totals.managerCount }] : []),
    { key: "mst", label: copy.mstHeld, value: totals.mst },
    { key: "declsPrev", label: fillCopy(copy.declsPrev, { p: months.prev }), value: totals.prevDecls },
    { key: "kpiPrev", label: fillCopy(copy.kpiPrev, { p: months.prev }), value: totals.prevKpi, point: true },
    { key: "declsCur", label: fillCopy(copy.declsCur, { m: months.cur }), value: totals.decls, href: "?tab=reports&view=teams" },
    { key: "kpiCur", label: fillCopy(copy.kpiCur, { m: months.cur }), value: totals.kpi, point: true, href: "?tab=reports&view=teams" },
  ];

  return (
    <div className="flex flex-wrap items-center gap-y-2" data-testid="team-numbers-strip">
      <div className="flex min-w-0 flex-1 flex-wrap items-center divide-x divide-ds-border-subtle">
        {entries.map((entry) => (
          <Entry key={entry.key} label={entry.label} value={entry.value} point={entry.point} href={entry.href} />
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
