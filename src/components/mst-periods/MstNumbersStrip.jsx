import React from "react";

import { cn } from "@/lib/utils";
import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";

const copy = MST_PERIODS_COPY;

// Strip số liệu một hàng với hairline dividers — không phải thẻ card (design 6.5, UI skill mục 3).
// Mỗi số là nút lọc bảng và nói rõ điều đó trong accessible name; số tờ khai thiếu người là link
// sang trang Tờ khai.
const ENTRIES = [
  { key: "", label: copy.strip.all },
  { key: "pending", label: copy.strip.pending },
  { key: "review", label: copy.strip.review },
  { key: "not_required", label: copy.strip.not_required },
  { key: "partial", label: copy.strip.partial },
  { key: "expired", label: copy.strip.expired },
  { key: "conflict", label: copy.strip.conflict },
];

const countOf = (counts, key) => {
  if (!key) return Number(counts?.total) || 0;
  return Number(counts?.[key]) || 0;
};

// Trang Tờ khai đọc tham số noStaff=1 từ URL khi khởi tạo (xem useDataImporterSessionController).
const DECLARATIONS_LIST_HREF = "?tab=import&importTab=list&noStaff=1";

export default function MstNumbersStrip({ counts, unassignedDeclarations = 0, activeState = "", onSelectState }) {
  return (
    <div className="flex flex-wrap items-stretch border-y border-ds-border-subtle" data-testid="mst-numbers-strip">
      {ENTRIES.map((entry, index) => {
        const count = countOf(counts, entry.key);
        const active = activeState === entry.key;
        return (
          <button
            key={entry.key || "all"}
            type="button"
            aria-pressed={active}
            aria-label={fillCopyTemplate(copy.strip.buttonName, { label: entry.label, n: count })}
            onClick={() => onSelectState?.(entry.key)}
            className={cn(
              "px-4 py-1 pl-0 text-left transition-[color,transform] duration-(--ds-duration-press) active:scale-[0.97]",
              index > 0 && "border-l border-ds-border-subtle pl-4",
              "focus-visible:outline-2 focus-visible:outline-ds-accent-ring focus-visible:-outline-offset-2",
            )}
          >
            <span
              className={cn(
                "block text-xl font-semibold leading-tight tabular-nums",
                active ? "text-ds-accent" : entry.key === "review" && count > 0 ? "text-ds-warning-text" : "text-ds-text-primary",
              )}
            >
              {count.toLocaleString("vi-VN")}
            </span>
            <span className={cn("block text-xs leading-tight", active ? "font-semibold text-ds-accent" : "text-ds-text-muted")}>
              {entry.label}
            </span>
          </button>
        );
      })}
      <a
        href={DECLARATIONS_LIST_HREF}
        className="ml-auto self-center px-2 py-1 text-right text-ds-accent hover:underline underline-offset-2"
      >
        <span className="block text-xl font-semibold leading-tight tabular-nums">
          {(Number(unassignedDeclarations) || 0).toLocaleString("vi-VN")}
        </span>
        <span className="block text-xs text-ds-text-muted">{copy.strip.unassignedDeclarations}</span>
      </a>
    </div>
  );
}
