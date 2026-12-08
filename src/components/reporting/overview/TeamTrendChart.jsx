import React from "react";
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ReportTooltip } from "@/components/reporting/shared/ReportTooltip.jsx";
import { formatTrendValue } from "@/components/reporting/overview/overviewMath.js";

// Mỗi tổ một đường điểm KPI theo tháng (spec report-page-upgrade design 6.2): dùng cho chế độ "Theo tổ" của
// "Xu hướng 6 tháng" và chế độ "Xu hướng" của "Điểm KPI theo tổ đội".
const AXIS_TICK = { fontSize: 12, fill: "var(--ds-text-muted)" };
const TEAM_COLOR_COUNT = 5;

const teamColor = (colorIndex) => `var(--ds-chart-${(colorIndex % TEAM_COLOR_COUNT) + 1})`;

export function TeamLegend({ teams }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
      {teams.map((team) => (
        <span key={team.key} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-0.5 w-4"
            style={{ background: teamColor(team.colorIndex) }}
          />
          <span>{team.name}</span>
        </span>
      ))}
    </div>
  );
}

export function TeamTrendChart({ teamSeries, animationActive = false }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={teamSeries.rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }} accessibilityLayer>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ds-border-subtle)" />
        <XAxis dataKey="period" tickLine={false} axisLine={false} tickMargin={8} tick={AXIS_TICK} />
        <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={48} />
        <Tooltip
          cursor={{ stroke: "var(--ds-border-strong)" }}
          content={
            <ReportTooltip
              buildContent={(row) => ({
                title: `Tháng ${row?.period || ""}`,
                lines: teamSeries.teams
                  .filter((team) => row?.[team.key] !== null && row?.[team.key] !== undefined)
                  .map((team) => ({ key: team.key, text: `${team.name}: ${formatTrendValue(row[team.key], "kpi")}` })),
              })}
            />
          }
        />
        {teamSeries.teams.map((team) => (
          <Line
            key={team.key}
            type="monotone"
            dataKey={team.key}
            name={team.name}
            stroke={teamColor(team.colorIndex)}
            strokeWidth={2}
            strokeDasharray={team.colorIndex >= TEAM_COLOR_COUNT ? "5 4" : undefined}
            dot={{ r: 3, fill: teamColor(team.colorIndex), strokeWidth: 0 }}
            activeDot={{ r: 5 }}
            connectNulls={false}
            isAnimationActive={animationActive}
            animationDuration={300}
          />
        ))}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
