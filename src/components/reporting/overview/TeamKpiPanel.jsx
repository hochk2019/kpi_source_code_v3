import React, { useMemo } from "react";

import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { RankedList } from "@/components/reporting/overview/RankedList.jsx";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import { TeamPrevMode } from "@/components/reporting/overview/teamModes/TeamPrevMode.jsx";
import { TeamShareMode } from "@/components/reporting/overview/teamModes/TeamShareMode.jsx";
import { TeamTrendMode } from "@/components/reporting/overview/teamModes/TeamTrendMode.jsx";
import { buildTrendTeamSeries } from "@/components/reporting/overview/overviewMath.js";
import { buildTeamPrevRows, buildTeamShares } from "@/components/reporting/overview/teamShareModel.js";

// TeamKpiPanel — khối "Điểm KPI theo tổ đội" (spec ui-refresh-2026 task 2.4, report-page-upgrade 6.2):
// bốn chế độ Tỷ trọng (mặc định, hai vòng tròn), Xếp hạng, Xu hướng, So kỳ trước.
// Tổ chỉ đếm số tờ (quản lý, spec team-roster-manager-dates 4.2) không bao giờ vào biểu đồ điểm; ở ba chế độ
// ngoài Tỷ trọng, một dòng dưới khối nêu tên và số tờ của họ.

const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const shareFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const MODE_OPTIONS = [
  { value: "share", label: "Tỷ trọng" },
  { value: "rank", label: "Xếp hạng" },
  { value: "trend", label: "Xu hướng" },
  { value: "prev", label: "So kỳ trước" },
];

export function TeamKpiPanel({
  teamList = [],
  trendSeries = [],
  previousTeams = null,
  onSelectTeam,
  viewMode = "share",
  onViewModeChange,

  animate = false,}) {
  const teams = useMemo(() => (Array.isArray(teamList) ? teamList : []), [teamList]);

  const shares = useMemo(() => buildTeamShares(teams), [teams]);
  const teamSeries = useMemo(() => buildTrendTeamSeries(trendSeries), [trendSeries]);
  const prevRows = useMemo(() => buildTeamPrevRows(teams, previousTeams), [teams, previousTeams]);
  const countOnlyTeams = useMemo(
    () => teams.filter((team) => team?.countOnly && (Number(team.stats?.decls) || 0) > 0),
    [teams],
  );

  const rankRows = useMemo(() => {
    const eligible = teams.filter((team) => !team?.countOnly);
    const totalKpi = eligible.reduce((sum, team) => sum + (Number(team.stats?.kpi) || 0), 0);
    const sorted = [...eligible].sort((a, b) => {
      const diff = (Number(b.stats?.kpi) || 0) - (Number(a.stats?.kpi) || 0);
      if (diff !== 0) return diff;
      return String(a.name || "").localeCompare(String(b.name || ""), "vi");
    });
    return sorted.map((team) => {
      const kpi = Number(team.stats?.kpi) || 0;
      return {
        key: team.key,
        name: team.name,
        secondary: `${intFormat.format(team.stats?.decls || 0)} tờ khai`,
        value: kpi,
        valueText: kpiFormat.format(kpi),
        raw: team,
        share: totalKpi > 0 ? (kpi / totalKpi) * 100 : 0,
        members: Array.isArray(team.members) ? team.members.length : 0,
      };
    });
  }, [teams]);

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
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <PanelTitle title="Điểm KPI theo tổ đội" caption="trong kỳ" />
        <SegmentedControl
          label="Kiểu hiển thị"
          value={viewMode}
          onChange={(next) => onViewModeChange && onViewModeChange(next)}
          options={MODE_OPTIONS}
        />
      </div>

      {viewMode === "share" ? <TeamShareMode shares={shares} onSelectTeam={onSelectTeam} animate={animate} /> : null}
      {viewMode === "rank" ? (
        <RankedList
          rows={rankRows}
          onSelect={onSelectTeam ? (row) => onSelectTeam(row.raw) : undefined}
          renderTooltip={renderTooltip}
          emptyMessage="Chưa có tổ đội trong kỳ"
        />
      ) : null}
      {viewMode === "trend" ? <TeamTrendMode teamSeries={teamSeries} animate={animate} /> : null}
      {viewMode === "prev" ? <TeamPrevMode rows={prevRows} hasPrevious={Array.isArray(previousTeams)} animate={animate} /> : null}

      {viewMode !== "share" && countOnlyTeams.length > 0 ? (
        <div className="mt-2 space-y-0.5 text-xs text-[color:var(--ds-text-muted)]">
          {countOnlyTeams.map((team) => (
            <p key={team.key}>
              {team.name}: {intFormat.format(team.stats?.decls || 0)} tờ khai, chỉ đếm số tờ, không tính điểm.
            </p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
