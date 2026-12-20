import React, { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { TeamTrendChart } from "@/components/reporting/overview/TeamTrendChart.jsx";
import { ReportTooltip } from "@/components/reporting/shared/ReportTooltip.jsx";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import {
  buildTrendChartRows,
  buildTrendTeamSeries,
  buildTrendTooltipLines,
  formatTrendValue,
} from "@/components/reporting/overview/overviewMath.js";

const TABLE_TOGGLE_CLASS =
  "rounded-[6px] border border-[color:var(--ds-border-subtle)] px-3 py-1 text-xs font-medium text-[color:var(--ds-text-secondary)] transition-colors hover:bg-[color:var(--ds-surface-muted)]";
const SECTION_CLASS =
  "rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-4";
const AXIS_TICK = { fontSize: 12, fill: "var(--ds-text-muted)" };

function LegendItem({ swatch, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {swatch}
      <span>{label}</span>
    </span>
  );
}

function AllLegend() {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
      <LegendItem
        swatch={<span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[color:var(--ds-chart-1)] opacity-80" />}
        label="Tờ khai (cột, trục trái)"
      />
      <LegendItem
        swatch={<span aria-hidden="true" className="inline-block h-0.5 w-4 bg-[color:var(--ds-chart-3)]" />}
        label="Điểm KPI (đường, trục phải)"
      />
      <LegendItem
        swatch={<span aria-hidden="true" className="inline-block h-0 w-4 border-t-2 border-dashed border-[color:var(--ds-text-muted)]" />}
        label="Điểm KPI cùng kỳ năm trước"
      />
    </div>
  );
}

function TrendTable({ mode, rows, teamSeries }) {
  const numberCell = "whitespace-nowrap py-1.5 pr-4 text-right tabular-nums";
  const head = "whitespace-nowrap py-1.5 pr-4 font-medium text-right";

  return (
    <div className="mt-4 overflow-auto">
      <table className="w-full min-w-max text-sm">
        <thead>
          <tr className="border-b border-[color:var(--ds-border-subtle)] text-left text-xs text-[color:var(--ds-text-muted)]">
            <th scope="col" className="whitespace-nowrap py-1.5 pr-4 font-medium">Tháng</th>
            {mode === "all" ? (
              <>
                <th scope="col" className={head}>Tờ khai</th>
                <th scope="col" className={head}>Điểm KPI</th>
                <th scope="col" className={head}>Tờ khai năm trước</th>
                <th scope="col" className={head}>Điểm KPI năm trước</th>
              </>
            ) : (
              teamSeries.teams.flatMap((team) => [
                <th key={`${team.key}-decls`} scope="col" className={head}>{`${team.name} · Tờ khai`}</th>,
                <th key={`${team.key}-kpi`} scope="col" className={head}>{`${team.name} · Điểm KPI`}</th>,
              ])
            )}
          </tr>
        </thead>
        <tbody>
          {(mode === "all" ? rows : teamSeries.rows).map((row) => (
            <tr key={row.period} className="border-b border-[color:var(--ds-border-subtle)] last:border-b-0">
              <td className="whitespace-nowrap py-1.5 pr-4 text-[color:var(--ds-text-primary)]">{row.period}</td>
              {mode === "all" ? (
                <>
                  <td className={`${numberCell} text-[color:var(--ds-text-primary)]`}>{formatTrendValue(row.decls, "decls")}</td>
                  <td className={`${numberCell} text-[color:var(--ds-text-primary)]`}>{formatTrendValue(row.kpi, "kpi")}</td>
                  <td className={`${numberCell} text-[color:var(--ds-text-muted)]`}>
                    {row.declsPrev === null ? "—" : formatTrendValue(row.declsPrev, "decls")}
                  </td>
                  <td className={`${numberCell} text-[color:var(--ds-text-muted)]`}>
                    {row.kpiPrev === null ? "—" : formatTrendValue(row.kpiPrev, "kpi")}
                  </td>
                </>
              ) : (
                teamSeries.teams.flatMap((team) => {
                  const value = row[team.key];
                  return [
                    <td key={`${team.key}-decls`} className={`${numberCell} text-[color:var(--ds-text-primary)]`}>
                      {value === null ? "—" : formatTrendValue(value.decls, "decls")}
                    </td>,
                    <td key={`${team.key}-kpi`} className={`${numberCell} text-[color:var(--ds-text-primary)]`}>
                      {value === null ? "—" : formatTrendValue(value.kpi, "kpi")}
                    </td>,
                  ];
                })
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Biểu đồ "Xu hướng 6 tháng" của view Tổng quan (spec report-page-upgrade design 6.2): sáu tháng kết thúc ở
// tháng của kỳ đang chọn, không đổi theo kỳ. Chế độ "Tờ khai và điểm KPI": cột = số tờ khai (trục trái),
// đường = điểm KPI (trục phải), đường đứt = điểm KPI cùng kỳ năm trước. Chế độ "Theo tổ": mỗi tổ một ô,
// cột = số tờ khai, đường = điểm KPI.
// Animation do prop animate điều khiển (design 12: vào trang một lần mỗi kỳ, tắt khi reduced-motion).
// months (6 | 12) chỉ đổi tiêu đề/nhãn: ReportOverviewView đã cắt data theo lựa chọn; có
// onMonthsChange thì hiện nút chọn 6/12 tháng.
export function TrendChart({ data = [], animate = false, months = 6, onMonthsChange }) {
  const [mode, setMode] = useState("all");
  const [viewMode, setViewMode] = useState("chart");

  const animationActive = Boolean(animate);

  const rows = useMemo(() => buildTrendChartRows(data), [data]);
  const teamSeries = useMemo(() => buildTrendTeamSeries(data), [data]);

  if (!Array.isArray(data) || data.length === 0) {
    return (
      <section className={SECTION_CLASS}>
        <PanelTitle title={`Xu hướng ${months} tháng`} level={3} size="base" />
        <p className="mt-3 text-sm text-[color:var(--ds-text-muted)]">Chưa có dữ liệu để hiển thị biểu đồ xu hướng.</p>
      </section>
    );
  }

  const caption = `${rows[0].period} đến ${rows[rows.length - 1].period}, không đổi theo kỳ đang chọn`;
  const ariaLabel =
    mode === "all"
      ? `Số tờ khai và điểm KPI ${months} tháng gần đây, có điểm KPI cùng kỳ năm trước`
      : `Số tờ khai và điểm KPI của từng tổ trong ${months} tháng gần đây`;

  return (
    <section className={SECTION_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PanelTitle title={`Xu hướng ${months} tháng`} caption={caption} level={3} size="base" />
        <div className="flex flex-wrap items-center gap-2">
          {onMonthsChange ? (
            <SegmentedControl
              label="Số tháng xu hướng"
              value={String(months)}
              onChange={(next) => onMonthsChange(Number(next))}
              options={[
                { value: "6", label: "6 tháng" },
                { value: "12", label: "12 tháng" },
              ]}
            />
          ) : null}
          <SegmentedControl
            label="Chế độ biểu đồ"
            value={mode}
            onChange={setMode}
            options={[
              { value: "all", label: "Tờ khai và điểm KPI" },
              { value: "team", label: "Theo tổ" },
            ]}
          />
          <button
            type="button"
            onClick={() => setViewMode(viewMode === "chart" ? "table" : "chart")}
            className={TABLE_TOGGLE_CLASS}
          >
            {viewMode === "chart" ? "Xem dạng bảng" : "Xem biểu đồ"}
          </button>
        </div>
      </div>

      {viewMode === "table" ? (
        <TrendTable mode={mode} rows={rows} teamSeries={teamSeries} />
      ) : (
        <>
          {mode === "team" ? (
            <div className="mt-4">
              <TeamTrendChart teamSeries={teamSeries} animationActive={animationActive} />
            </div>
          ) : (
          <div className="mt-4 h-64 w-full" role="img" aria-label={ariaLabel}>
            <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }} accessibilityLayer>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ds-border-subtle)" />
                  <XAxis dataKey="period" tickLine={false} axisLine={false} tickMargin={8} tick={AXIS_TICK} />
                  <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={AXIS_TICK} width={44} allowDecimals={false} />
                  <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={AXIS_TICK} width={48} />
                  <Tooltip
                    cursor={{ fill: "var(--ds-surface-muted)", opacity: 0.5 }}
                    content={<ReportTooltip buildContent={buildTrendTooltipLines} />}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="decls"
                    name="Tờ khai"
                    fill="var(--ds-chart-1)"
                    fillOpacity={0.8}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                    isAnimationActive={animationActive}
                    animationDuration={300}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="kpi"
                    name="Điểm KPI"
                    stroke="var(--ds-chart-3)"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: "var(--ds-chart-3)", strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                    isAnimationActive={animationActive}
                    animationDuration={300}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="kpiPrev"
                    name="Điểm KPI cùng kỳ năm trước"
                    stroke="var(--ds-text-muted)"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                    dot={false}
                    activeDot={{ r: 4 }}
                    connectNulls={false}
                    isAnimationActive={animationActive}
                    animationDuration={300}
                  />
                </ComposedChart>
            </ResponsiveContainer>
          </div>
          )}
          {mode === "all" ? <AllLegend /> : null}
        </>
      )}
    </section>
  );
}
