import React, { useMemo } from "react";

import { RankedList } from "@/components/reporting/overview/RankedList.jsx";

// TeamKpiPanel — bảng "Điểm KPI theo tổ đội" (spec ui-refresh-2026 task 2.4):
// xếp tổ theo điểm KPI giảm dần, thanh bar tỷ lệ; tooltip cho biết điểm KPI,
// tỷ trọng trong tổng điểm, số tờ khai và số nhân viên. Click mở view tổ đội.
// Slice 2.4b (yêu cầu của Lan): toggle Xếp hạng/Tỷ trọng — chế độ Tỷ trọng hiển thị
// donut conic-gradient (màu --ds-chart-1..5) + legend click được, thay thế pie cũ
// một cách linh hoạt thay vì bỏ hẳn.

const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const shareFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const CHART_COLOR_COUNT = 5;

function chartColor(index) {
  return `var(--ds-chart-${(index % CHART_COLOR_COUNT) + 1})`;
}

function TeamShareView({ rows, totalKpi, onSelectTeam }) {
  if (!rows.length || totalKpi <= 0) {
    return (
      <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">
        Chưa có điểm KPI trong kỳ
      </p>
    );
  }

  const segments = [];
  let cursor = 0;
  rows.forEach((row, index) => {
    const start = cursor;
    cursor += row.share;
    segments.push(`${chartColor(index)} ${start}% ${cursor}%`);
  });

  return (
    <div className="flex flex-col items-center gap-3 px-1 py-2 sm:flex-row sm:items-start">
      <div className="relative h-36 w-36 shrink-0">
        <div
          data-testid="team-share-donut"
          role="img"
          aria-label="Biểu đồ tròn tỷ trọng điểm KPI theo tổ đội"
          className="h-full w-full rounded-full"
          style={{ backgroundImage: `conic-gradient(${segments.join(", ")})` }}
        />
        <div className="absolute inset-[20px] flex flex-col items-center justify-center rounded-full bg-[color:var(--ds-surface-card)]">
          <span
            className="text-base font-semibold leading-5 text-[color:var(--ds-text-primary)]"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {kpiFormat.format(totalKpi)}
          </span>
          <span className="text-[11px] leading-4 text-[color:var(--ds-text-muted)]">Tổng điểm</span>
        </div>
      </div>
      <ul className="min-w-0 w-full flex-1">
        {rows.map((row, index) => {
          const inner = (
            <>
              <span
                aria-hidden="true"
                className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: chartColor(index) }}
              />
              <span data-testid="team-share-legend-name" className="min-w-0 flex-1 truncate text-[13px] font-medium text-[color:var(--ds-text-primary)]">
                {row.name}
              </span>
              <span
                className="shrink-0 text-[13px] font-semibold text-[color:var(--ds-text-primary)]"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {shareFormat.format(row.share)}%
              </span>
              <span
                className="w-14 shrink-0 text-right text-xs text-[color:var(--ds-text-muted)]"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {kpiFormat.format(row.value)}
              </span>
            </>
          );
          const rowClass = "flex w-full items-center gap-2 rounded-[6px] px-2 py-1 text-left min-h-[24px]";
          return (
            <li key={row.key ?? index}>
              {onSelectTeam ? (
                <button
                  type="button"
                  className={`${rowClass} cursor-pointer hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring)]`}
                  onClick={() => onSelectTeam(row.raw)}
                >
                  {inner}
                </button>
              ) : (
                <div className={rowClass}>{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function TeamKpiPanel({ teamList = [], onSelectTeam, viewMode = "rank", onViewModeChange }) {
  const rows = useMemo(() => {
    // Tổ countOnly (quản lý chỉ đếm số tờ, spec team-roster-manager-dates 4.2):
    // không xếp hạng, không vào donut, không tính vào tổng điểm.
    const eligible = (Array.isArray(teamList) ? teamList : []).filter((team) => !team?.countOnly);
    const totalKpi = eligible.reduce((sum, team) => sum + (Number(team.stats?.kpi) || 0), 0);
    const sorted = [...eligible].sort((a, b) => {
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

  const totalKpi = useMemo(() => rows.reduce((sum, row) => sum + row.value, 0), [rows]);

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
        <h2 className="text-sm font-semibold text-[color:var(--ds-text-primary)]" style={{ fontFamily: "var(--font-display)" }}>
          Điểm KPI theo tổ đội
        </h2>
        <div role="group" aria-label="Kiểu hiển thị" className="flex rounded-[6px] border border-[color:var(--ds-border-subtle)] p-0.5">
          {[
            { key: "rank", label: "Xếp hạng" },
            { key: "share", label: "Tỷ trọng" },
          ].map((option) => {
            const active = viewMode === option.key;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                onClick={() => onViewModeChange && onViewModeChange(option.key)}
                className={`min-h-[24px] rounded-[5px] px-2 text-xs font-medium ${
                  active
                    ? "bg-[color:var(--ds-accent)] text-[color:var(--ds-text-inverse)]"
                    : "text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      {viewMode === "share" ? (
        <TeamShareView rows={rows} totalKpi={totalKpi} onSelectTeam={onSelectTeam} />
      ) : (
        <RankedList
          rows={rows}
          onSelect={onSelectTeam ? (row) => onSelectTeam(row.raw) : undefined}
          renderTooltip={renderTooltip}
          emptyMessage="Chưa có tổ đội trong kỳ"
        />
      )}
    </section>
  );
}
