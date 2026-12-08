import React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ReportTooltip } from "@/components/reporting/shared/ReportTooltip.jsx";
import { buildTeamPrevTooltip } from "@/components/reporting/overview/teamShareModel.js";

// Chế độ "So kỳ trước" (design 6.2): mỗi tổ hai cột "Kỳ này" (--ds-chart-1) và "Kỳ trước"
// (--ds-chart-5, mờ 0,6) từ report.previous.teams; tổ vắng ở kỳ trước có 0.
const AXIS_TICK = { fontSize: 12, fill: "var(--ds-text-muted)" };

export function TeamPrevMode({ rows, hasPrevious, animate = false }) {
  if (!hasPrevious) {
    return (
      <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">Chưa có số liệu kỳ trước</p>
    );
  }
  if (rows.length === 0) {
    return (
      <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">Chưa có tổ đội trong kỳ</p>
    );
  }

  return (
    <div>
      <div className="h-56 w-full" role="img" aria-label="Điểm KPI của từng tổ, kỳ này so với kỳ trước">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ds-border-subtle)" />
            <XAxis dataKey="name" tickLine={false} axisLine={false} tickMargin={8} tick={AXIS_TICK} />
            <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={48} />
            <Tooltip
              cursor={{ fill: "var(--ds-surface-muted)", opacity: 0.5 }}
              content={<ReportTooltip buildContent={buildTeamPrevTooltip} />}
            />
            <Bar dataKey="kpi" name="Kỳ này" fill="var(--ds-chart-1)" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={Boolean(animate)} animationDuration={500} />
            <Bar
              dataKey="prev"
              name="Kỳ trước"
              fill="var(--ds-chart-5)"
              fillOpacity={0.6}
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
              isAnimationActive={Boolean(animate)} animationDuration={500}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[color:var(--ds-chart-1)]" />
          Kỳ này
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[color:var(--ds-chart-5)] opacity-60" />
          Kỳ trước
        </span>
      </div>
    </div>
  );
}
