import React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { REPORT_VIEWS, REPORT_VIEW_LABELS } from "@/components/reporting/reportViews.js";
import { cn } from "@/lib/utils";

// Sub-header view tabs cua trang "Bao cao KPI" (design.md muc 4): tablist trai,
// khong animation, arrow-key theo chuan WAI-ARIA (Radix xu ly san).
export function ReportViewTabs({ activeView, onChange, isGuest = false }) {
  const views = isGuest
    ? REPORT_VIEWS.filter((view) => view !== "schedule")
    : REPORT_VIEWS;

  return (
    <TabsPrimitive.Root value={activeView} onValueChange={onChange}>
      <TabsPrimitive.List
        aria-label="Chế độ xem báo cáo"
        className="flex flex-wrap items-center gap-1"
      >
        {views.map((view) => (
          <TabsPrimitive.Trigger
            key={view}
            value={view}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium",
              "text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent-ring)]",
              "data-[state=active]:bg-[color:var(--ds-nav-active-bg)] data-[state=active]:text-[color:var(--ds-nav-active-text)]",
            )}
          >
            {REPORT_VIEW_LABELS[view]}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  );
}

export default ReportViewTabs;
