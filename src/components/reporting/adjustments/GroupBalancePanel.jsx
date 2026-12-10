import React, { useState } from "react";
import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { ReportTooltipBox } from "@/components/reporting/shared/ReportTooltip.jsx";

// R2 — cán cân cộng – trừ theo nhóm phiếu (spec report-adjustments-stats design mục 5):
// thanh CSS thuần, trục 0 chung giữa hai nửa bằng nhau; dài thanh = |phần| ÷ max |phần| mọi nhóm.
// Dưới 640px nhãn nhóm lên dòng riêng để thanh giữ đủ bề ngang.
export function GroupBalancePanel({ groups, formatDecimal }) {
  const [hovered, setHovered] = useState(null);
  const rows = Array.isArray(groups) ? groups : [];
  const maxPart = rows.reduce((max, group) => Math.max(max, group.positive, group.negative), 0);
  return (
    <section className="rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3">
      <PanelTitle level={3} title="Cán cân cộng – trừ theo nhóm" caption="Chỉ tính phiếu đã duyệt" />
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-[color:var(--ds-text-muted)]">Chưa có phiếu đã duyệt nào trong kỳ.</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((group) => {
            const negativeWidth = maxPart ? (group.negative / maxPart) * 100 : 0;
            const positiveWidth = maxPart ? (group.positive / maxPart) * 100 : 0;
            return (
              <li
                key={group.key}
                className="relative"
                onMouseEnter={() => setHovered(group.key)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(group.key)}
                onBlur={() => setHovered(null)}
                tabIndex={0}
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="w-full text-xs font-medium text-[color:var(--ds-text-secondary)] sm:w-36 sm:shrink-0">
                    {group.label}
                  </span>
                  <div className="flex h-5 min-w-0 flex-1 items-center">
                    <div className="flex h-full flex-1 justify-end">
                      <div
                        className="h-full rounded-l-[3px] bg-[color:var(--ds-destructive)]"
                        style={{ width: `${negativeWidth}%`, opacity: group.negative ? 0.85 : 0 }}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="h-full w-px shrink-0 bg-[color:var(--ds-border-strong,var(--ds-text-muted))]" aria-hidden="true" />
                    <div className="flex h-full flex-1">
                      <div
                        className="h-full rounded-r-[3px] bg-[color:var(--ds-success)]"
                        style={{ width: `${positiveWidth}%`, opacity: group.positive ? 0.85 : 0 }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                  <span
                    className={`w-16 shrink-0 text-right text-xs font-semibold tabular-nums ${
                      group.net > 0
                        ? "text-[color:var(--ds-success-text)]"
                        : group.net < 0
                          ? "text-[color:var(--ds-destructive)]"
                          : "text-[color:var(--ds-text-muted)]"
                    }`}
                  >
                    {group.net > 0 ? "+" : group.net < 0 ? "−" : ""}
                    {formatDecimal(Math.abs(group.net))}
                  </span>
                </div>
                {hovered === group.key ? (
                  <div className="pointer-events-none absolute left-1/2 top-full z-10 -translate-x-1/2 pt-1">
                    <ReportTooltipBox
                      title={`${group.label} · ${group.count} phiếu`}
                      lines={[
                        [`Điểm cộng`, `+${formatDecimal(group.positive)}`],
                        [`Điểm trừ`, `−${formatDecimal(group.negative)}`],
                        ...group.categories.map((cat) => [cat.label, `${formatDecimal(cat.points)} điểm · ${cat.count} phiếu`]),
                      ]}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default GroupBalancePanel;
