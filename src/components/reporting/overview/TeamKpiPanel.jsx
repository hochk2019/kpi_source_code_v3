import React, { useMemo } from "react";

import { RankedList } from "@/components/reporting/overview/RankedList.jsx";

// TeamKpiPanel — bảng "Điểm KPI theo tổ đội" (spec ui-refresh-2026 task 2.4):
// xếp tổ theo điểm KPI giảm dần, thanh bar tỷ lệ; tooltip cho biết điểm KPI,
// tỷ trọng trong tổng điểm, số tờ khai và số nhân viên. Click mở view tổ đội.

const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const shareFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function TeamKpiPanel({ teamList = [], onSelectTeam }) {
  const rows = useMemo(() => {
    const totalKpi = (Array.isArray(teamList) ? teamList : []).reduce((sum, team) => sum + (Number(team.stats?.kpi) || 0), 0);
    const sorted = [...(Array.isArray(teamList) ? teamList : [])].sort((a, b) => {
      const diff = (Number(b.stats?.kpi) || 0) - (Number(a.stats?.kpi) || 0);
      if (diff !== 0) return diff;
      return String(a.name || "").localeCompare(String(b.name || ""), "vi");
    });
    return sorted.map((team) => {
      const kpi = Number(team.stats?.kpi) || 0;
      const share = totalKpi > 0 ? (kpi / totalKpi) * 100 : 0;
      const members = Array.isArray(team.members) ? team.members.length : 0;
      return {
        key: team.key,
        name: team.name,
        secondary: `${intFormat.format(team.stats?.decls || 0)} tờ khai`,
        value: kpi,
        valueText: kpiFormat.format(kpi),
        raw: team,
        share,
        members,
      };
    });
  }, [teamList]);

  const renderTooltip = useMemo(
    () => (row) => ({
      title: row.name,
      lines: [
        { key: "kpi", text: `Điểm KPI: ${kpiFormat.format(row.value)}` },
        { key: "share", text: `Tỷ trọng: ${shareFormat.format(row.share)}%` },
        { key: "decls", text: `Tờ khai: ${intFormat.format(row.raw?.stats?.decls || 0)}` },
        { key: "members", text: `${row.members} nhân viên` },
      ],
    }),
    [],
  );

  return (
    <section
      aria-label="Điểm KPI theo tổ đội"
      className="rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
    >
      <div className="mb-2">
        <h2 className="text-sm font-semibold text-[color:var(--ds-text-primary)]" style={{ fontFamily: "var(--font-display)" }}>
          Điểm KPI theo tổ đội
        </h2>
      </div>
      <RankedList
        rows={rows}
        onSelect={onSelectTeam ? (row) => onSelectTeam(row.raw) : undefined}
        renderTooltip={renderTooltip}
        emptyMessage="Chưa có tổ đội trong kỳ"
      />
    </section>
  );
}
