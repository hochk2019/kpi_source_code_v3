import React from "react";

const TONE_CLASS = {
  up: "text-[color:var(--ds-success-text)]",
  down: "text-[color:var(--ds-destructive)]",
};

// Strip 5 ô số liệu đầu trang Tổng quan (spec ui-refresh-2026 task 2.3, design 4.1):
// MỘT dải có viền với đường chia giữa các ô — không phải 5 card rời.
// cells: [{ key, label, value, subtext, tone: "up" | "down" | null }] — build bởi
// buildStripCells trong overviewMath.js; component này chỉ trình bày.
export function KeyNumbersStrip({ cells = [] }) {
  return (
    <div
      data-testid="key-numbers-strip"
      className="flex flex-wrap rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]"
    >
      {cells.map((cell, index) => (
        <div
          key={cell.key}
          className={`min-w-[150px] flex-1 px-4 py-2.5 ${index > 0 ? "border-l border-[color:var(--ds-border-subtle)]" : ""}`}
        >
          <span className="block text-xs text-[color:var(--ds-text-muted)]">{cell.label}</span>
          <span className="block text-2xl font-semibold leading-[1.2] tabular-nums text-[color:var(--ds-text-primary)]">
            {cell.value}
            {cell.subtext ? (
              <small className={`ml-1.5 text-xs font-normal ${TONE_CLASS[cell.tone] || "text-[color:var(--ds-text-muted)]"}`}>
                {cell.subtext}
              </small>
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
}
