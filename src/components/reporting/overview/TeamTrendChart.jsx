import React from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ReportTooltip } from "@/components/reporting/shared/ReportTooltip.jsx";
import { formatTrendValue } from "@/components/reporting/overview/overviewMath.js";

// Mỗi tổ một ô: cột = số tờ khai, đường = điểm KPI (Lan chọn cách 2, 2026-12-19).
// Dùng cho chế độ "Theo tổ" của khối "Xu hướng N tháng".
const AXIS_TICK = { fontSize: 11, fill: "var(--ds-text-muted)" };
const TEAM_COLOR_COUNT = 5;

const teamColor = (colorIndex) => `var(--ds-chart-${(colorIndex % TEAM_COLOR_COUNT) + 1})`;

export function TeamComboLegend() {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[color:var(--ds-chart-1)] opacity-80" />
        <span>Tờ khai (cột, trục trái)</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-[color:var(--ds-text-primary)]" />
        <span>Điểm KPI (đường, trục phải)</span>
      </span>
    </div>
  );
}

function teamMonthRows(teamSeries, teamKey) {
  return teamSeries.rows.map((row) => {
    const value = row?.[teamKey];
    return {
      period: row?.period || "",
      decls: value ? value.decls : null,
      kpi: value ? value.kpi : null,
    };
  });
}

function teamTooltip(teamName) {
  return (row) => {
    if (!row || row.decls === null || row.kpi === null) return null;
    return {
      title: `Tháng ${row.period || ""}`,
      lines: [
        { key: "team", text: teamName },
        { key: "decls", text: `Tờ khai: ${formatTrendValue(row.decls, "decls")}` },
        { key: "kpi", text: `Điểm KPI: ${formatTrendValue(row.kpi, "kpi")}` },
      ],
    };
  };
}

export function TeamTrendChart({ teamSeries, animationActive = false }) {
  const monthCount = teamSeries.rows.length;
  if (!teamSeries.teams.length) {
    return (
      <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">Chưa có dữ liệu xu hướng theo tổ</p>
    );
  }

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        {teamSeries.teams.map((team) => {
          const data = teamMonthRows(teamSeries, team.key);
          const label = `${team.name}: số tờ khai và điểm KPI trong ${monthCount} tháng gần đây`;
          return (
            <div key={team.key} className="min-w-0">
              <p className="px-1 text-xs font-semibold text-[color:var(--ds-text-primary)]">{team.name}</p>
              <div className="mt-1 h-44 w-full" role="img" aria-label={label}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ds-border-subtle)" />
                    <XAxis dataKey="period" tickLine={false} axisLine={false} tickMargin={6} tick={AXIS_TICK} interval="preserveStartEnd" />
                    <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={AXIS_TICK} width={32} allowDecimals={false} />
                    <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={AXIS_TICK} width={36} />
                    <Tooltip
                      cursor={{ fill: "var(--ds-surface-muted)", opacity: 0.5 }}
                      content={<ReportTooltip buildContent={teamTooltip(team.name)} />}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="decls"
                      name="Tờ khai"
                      fill={teamColor(team.colorIndex)}
                      fillOpacity={0.8}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={18}
                      isAnimationActive={animationActive}
                      animationDuration={300}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="kpi"
                      name="Điểm KPI"
                      stroke="var(--ds-text-primary)"
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: "var(--ds-text-primary)", strokeWidth: 0 }}
                      activeDot={{ r: 4 }}
                      connectNulls={false}
                      isAnimationActive={animationActive}
                      animationDuration={300}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        })}
      </div>
      <TeamComboLegend />
    </div>
  );
}
