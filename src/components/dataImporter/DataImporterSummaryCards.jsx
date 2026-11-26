import React from "react";

const CHIP_BASE =
  "inline-flex h-9 items-center gap-2 rounded-full border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-3 shadow-sm";
const CHIP_ACTIVE =
  "border-[color:var(--ds-accent-ring)] bg-[color:var(--ds-accent-soft)]";
const CHIP_INTERACTIVE =
  "cursor-pointer transition hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent-ring)]";

/**
 * Dải số liệu 1 dòng. Ô có `cardActions[card.actionKey]` thành nút bật/tắt
 * (aria-pressed) để bấm là lọc; ô không có hành động vẫn là nhãn tĩnh.
 */
export default function DataImporterSummaryCards({
  summaryCards = [],
  cardSurfaceClass = "",
  cardActions = {},
}) {
  if (!summaryCards.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tóm tắt danh sách tờ khai">
      {summaryCards.map((card) => {
        const action = card?.actionKey ? cardActions[card.actionKey] : null;
        const value = card.value?.toLocaleString?.("vi-VN") ?? card.value;
        const body = (
          <>
            <span className="text-xs uppercase tracking-wide text-[color:var(--ds-text-muted)]">
              {card.label}
            </span>
            <span className="text-sm font-semibold text-[color:var(--ds-text-primary)]">{value}</span>
          </>
        );
        return action ? (
          <button
            key={card.label}
            type="button"
            aria-pressed={Boolean(action.active)}
            onClick={() => action.onToggle?.(!action.active)}
            className={`${CHIP_BASE} ${CHIP_INTERACTIVE} ${cardSurfaceClass} ${
              action.active ? CHIP_ACTIVE : ""
            }`}
            title={`${card.label}: bấm để ${action.active ? "bỏ lọc" : "lọc"}`}
          >
            {body}
          </button>
        ) : (
          <span key={card.label} className={`${CHIP_BASE} ${cardSurfaceClass}`}>
            {body}
          </span>
        );
      })}
    </div>
  );
}
