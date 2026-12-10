import React from "react";
import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { RankMove } from "@/components/reporting/shared/RankMove.jsx";

// R5 — điểm cộng trừ đổi hạng ai (spec report-adjustments-stats design mục 5):
// hạng KPI thuần → hạng sau cộng trừ, mũi tên RankMove, click tên mở view nhân viên.
export function RankShiftPanel({ shifts, onSelectStaff }) {
  const rows = Array.isArray(shifts) ? shifts : [];
  return (
    <section className="flex min-h-0 flex-col rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3">
      <PanelTitle level={3} title="Điểm cộng trừ đổi hạng" caption="Hạng KPI thuần so với hạng sau cộng trừ" />
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-[color:var(--ds-text-muted)]">Không ai đổi hạng vì phiếu trong kỳ này.</p>
      ) : (
        <ul className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {rows.map((entry) => (
            <li key={entry.key} className="flex h-8 items-center gap-2 border-b border-[color:var(--ds-border-subtle)] last:border-0">
              {onSelectStaff ? (
                <button
                  type="button"
                  onClick={() => onSelectStaff(entry.key)}
                  className="min-w-0 flex-1 truncate text-left text-sm text-[color:var(--ds-text-primary)] hover:text-[color:var(--ds-primary)] hover:underline underline-offset-2"
                >
                  {entry.name}
                </button>
              ) : (
                <span className="min-w-0 flex-1 truncate text-sm text-[color:var(--ds-text-primary)]">{entry.name}</span>
              )}
              <span className="shrink-0 text-xs tabular-nums text-[color:var(--ds-text-muted)]">
                hạng {entry.pureRank} → {entry.rank}
              </span>
              <RankMove move={entry.change} />
              <span
                className={`w-12 shrink-0 text-right text-xs font-medium tabular-nums ${
                  entry.points > 0 ? "text-[color:var(--ds-success-text)]" : "text-[color:var(--ds-destructive)]"
                }`}
                title="Tổng điểm cộng trừ"
              >
                {entry.points > 0 ? "+" : "−"}
                {Math.abs(entry.points)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default RankShiftPanel;
