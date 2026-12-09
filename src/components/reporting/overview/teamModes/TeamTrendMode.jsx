import React from "react";

import { TeamLegend, TeamTrendChart } from "@/components/reporting/overview/TeamTrendChart.jsx";

// Chế độ "Xu hướng" (design 6.2): các đường theo tổ của "Xu hướng 6 tháng", kèm chú giải.
export function TeamTrendMode({ teamSeries, animate = false }) {
  if (teamSeries.teams.length === 0) {
    return (
      <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">Chưa có dữ liệu xu hướng theo tổ</p>
    );
  }
  return (
    <div>
      <div className="h-56 w-full" role="img" aria-label={`Điểm KPI của từng tổ trong ${teamSeries.rows.length} tháng gần đây`}>
        <TeamTrendChart teamSeries={teamSeries} animationActive={Boolean(animate)} />
      </div>
      <TeamLegend teams={teamSeries.teams} />
    </div>
  );
}
