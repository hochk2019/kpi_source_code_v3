import React, { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { ReportTooltip } from "@/components/reporting/shared/ReportTooltip.jsx";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";
import { buildDailyVolume, buildWeekdayVolume } from "@/components/reporting/overview/volumeModel.js";

// "Khối lượng theo ngày" (spec report-page-upgrade design 6.4): biểu đồ cột thay cho lịch nhiệt.
// Ngày làm việc --ds-chart-1, cuối tuần --ds-chart-5, đường trung bình đứt --ds-chart-3.
// Hai chế độ: "Theo ngày" (một cột một ngày, có đường trung bình ngày làm việc, ghi số ở cột cao nhất)
// và "Theo thứ" (bảy cột T2..CN, trung bình mỗi thứ). Bấm một cột mở trang Tờ khai của đúng ngày đó;
// dạng bảng là đường đi bàn phím tới từng ngày.

const WEEKDAY_NAMES = ["", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"];
const WEEKDAY_SHORT = ["", "T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const AXIS_TICK = { fontSize: 12, fill: "var(--ds-text-muted)" };
const SECTION_CLASS =
  "rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-4";
const TABLE_TOGGLE_CLASS =
  "rounded-[6px] border border-[color:var(--ds-border-subtle)] px-3 py-1 text-xs font-medium text-[color:var(--ds-text-secondary)] transition-colors hover:bg-[color:var(--ds-surface-muted)]";

function formatValue(value, metric) {
  return new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: metric === "kpi" ? 1 : 0,
    maximumFractionDigits: metric === "kpi" ? 1 : 0,
  }).format(Number(value || 0));
}

function formatDecimal(value) {
  return new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(value || 0));
}

function formatDateSlash(date) {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || "") || [];
  return day ? `${day}/${month}/${year}` : date;
}

function unitOf(metric) {
  return metric === "kpi" ? "điểm KPI" : "tờ khai";
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = () => setReduced(media.matches);
    media.addEventListener?.("change", handleChange);
    return () => media.removeEventListener?.("change", handleChange);
  }, []);
  return reduced;
}

function buildDayTooltip(row) {
  if (!row || !row.date) return null;
  return {
    title: `${WEEKDAY_NAMES[row.weekday]}, ${formatDateSlash(row.date)}`,
    lines: [
      { key: "decls", text: `Tờ khai: ${formatValue(row.decls, "decls")}` },
      { key: "kpi", text: `Điểm KPI: ${formatValue(row.kpi, "kpi")}` },
      { key: "hint", text: "Bấm để mở tờ khai của ngày này" },
    ],
  };
}

function makeWeekdayTooltip(metric) {
  return (row) => {
    if (!row || !row.weekday) return null;
    return {
      title: WEEKDAY_NAMES[row.weekday],
      lines: [
        { key: "avg", text: `Trung bình ${formatValue(row.average, metric)} ${unitOf(metric)} mỗi ngày` },
        { key: "days", text: `${row.days} ngày trong kỳ, tổng ${formatValue(row.total, metric)}` },
      ],
    };
  };
}

function defaultNavigate(href) {
  window.location.href = href;
}

function LegendSwatch({ className }) {
  return <span aria-hidden="true" className={`inline-block h-2.5 w-2.5 rounded-[2px] ${className}`} />;
}


function VolumeTable({ bars }) {
  const rows = bars.filter((bar) => bar.decls > 0 || bar.kpi > 0);
  const head = "py-1.5 pr-4 font-medium";
  const cell = "py-1.5 pr-4";
  if (rows.length === 0) {
    return <p className="mt-4 text-sm text-[color:var(--ds-text-muted)]">Chưa có ngày nào có tờ khai trong kỳ.</p>;
  }
  return (
    <div className="mt-4 max-h-72 overflow-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[color:var(--ds-border-subtle)] text-left text-xs text-[color:var(--ds-text-muted)]">
            <th scope="col" className={head}>Ngày</th>
            <th scope="col" className={head}>Thứ</th>
            <th scope="col" className={`${head} text-right`}>Tờ khai</th>
            <th scope="col" className={`${head} text-right`}>Điểm KPI</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((bar) => (
            <tr key={bar.date} className="border-b border-[color:var(--ds-border-subtle)] last:border-b-0">
              <td className={cell}>
                <a
                  href={declarationsHref({ from: bar.date, to: bar.date })}
                  className="font-medium text-[color:var(--ds-text-link,var(--ds-accent-text))] underline-offset-2 hover:underline"
                >
                  {formatDateSlash(bar.date)}
                </a>
              </td>
              <td className={`${cell} text-[color:var(--ds-text-secondary)]`}>{WEEKDAY_NAMES[bar.weekday]}</td>
              <td className={`${cell} text-right tabular-nums text-[color:var(--ds-text-primary)]`}>{formatValue(bar.decls, "decls")}</td>
              <td className={`${cell} text-right tabular-nums text-[color:var(--ds-text-primary)]`}>{formatValue(bar.kpi, "kpi")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DailyVolumeChart({ daily = [], onNavigate = defaultNavigate }) {
  const [mode, setMode] = useState("day");
  const [metric, setMetric] = useState("decls");
  const [viewMode, setViewMode] = useState("chart");
  const reducedMotion = useReducedMotion();

  const [firstPaint, setFirstPaint] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setFirstPaint(false), 350);
    return () => clearTimeout(timer);
  }, []);
  const animationActive = firstPaint && !reducedMotion;

  const dayVolume = useMemo(() => buildDailyVolume(daily, metric), [daily, metric]);
  const weekdayRows = useMemo(() => buildWeekdayVolume(daily, metric), [daily, metric]);

  const busiest = useMemo(() => {
    let best = null;
    for (const row of weekdayRows) {
      if (row.average > 0 && (!best || row.average > best.average)) best = row;
    }
    return best;
  }, [weekdayRows]);

  if (!Array.isArray(daily) || daily.length === 0) {
    return (
      <section className={SECTION_CLASS}>
        <PanelTitle title="Khối lượng theo ngày" caption="trong kỳ" level={3} size="base" />
        <p className="mt-3 text-sm text-[color:var(--ds-text-muted)]">Chưa có dữ liệu theo ngày trong kỳ.</p>
      </section>
    );
  }

  const chartRows = mode === "day"
    ? dayVolume.bars
    : weekdayRows.map((row) => ({ ...row, label: WEEKDAY_SHORT[row.weekday] }));
  const ariaLabel = metric === "kpi" ? "Điểm KPI theo ngày trong kỳ" : "Số tờ khai theo ngày trong kỳ";
  const unit = unitOf(metric);

  const rightNote = mode === "day"
    ? (dayVolume.peak ? `Cao nhất: ${formatDateSlash(dayVolume.peak.date).slice(0, 5)} với ${formatValue(dayVolume.peak.value, metric)} ${unit}` : null)
    : (busiest ? `${WEEKDAY_NAMES[busiest.weekday]} bận nhất, trung bình ${formatDecimal(busiest.average)} ${unit} mỗi ngày` : null);

  const handleBarClick = (row) => {
    if (mode !== "day" || !row || !row.date) return;
    onNavigate(declarationsHref({ from: row.date, to: row.date }));
  };

  return (
    <section className={SECTION_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PanelTitle title="Khối lượng theo ngày" caption="trong kỳ" level={3} size="base" />
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            label="Cách xem khối lượng"
            value={mode}
            onChange={setMode}
            options={[
              { value: "day", label: "Theo ngày" },
              { value: "weekday", label: "Theo thứ" },
            ]}
          />
          <SegmentedControl
            label="Chỉ số khối lượng"
            value={metric}
            onChange={setMetric}
            options={[
              { value: "decls", label: "Tờ khai" },
              { value: "kpi", label: "Điểm KPI" },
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
        <VolumeTable bars={dayVolume.bars} />
      ) : (
        <>
          <div className="mt-4 h-64 w-full" role="img" aria-label={ariaLabel}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRows} margin={{ top: 18, right: 12, left: 0, bottom: 0 }} accessibilityLayer>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ds-border-subtle)" />
                <XAxis
                  dataKey={mode === "day" ? "date" : "label"}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  tick={AXIS_TICK}
                  tickFormatter={mode === "day" ? (date) => String(date).slice(8, 10) : undefined}
                  interval={mode === "day" ? "preserveStartEnd" : 0}
                  minTickGap={mode === "day" ? 20 : 0}
                />
                <YAxis tickLine={false} axisLine={false} tick={AXIS_TICK} width={40} allowDecimals={metric === "kpi"} />
                <Tooltip
                  cursor={{ fill: "var(--ds-surface-muted)", opacity: 0.5 }}
                  content={<ReportTooltip buildContent={mode === "day" ? buildDayTooltip : makeWeekdayTooltip(metric)} />}
                />
                {mode === "day" && dayVolume.average !== null ? (
                  <ReferenceLine
                    y={dayVolume.average}
                    stroke="var(--ds-chart-3)"
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                    label={{
                      value: `Trung bình ngày làm việc: ${formatDecimal(dayVolume.average)}`,
                      position: "insideTopLeft",
                      style: { fontSize: 11, fill: "var(--ds-chart-3)" },
                    }}
                  />
                ) : null}
                <Bar
                  dataKey={mode === "day" ? "value" : "average"}
                  fill="var(--ds-chart-1)"
                  fillOpacity={0.85}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={mode === "day" ? 22 : 44}
                  cursor={mode === "day" ? "pointer" : "default"}
                  isAnimationActive={animationActive}
                  animationDuration={300}
                  onClick={(data) => handleBarClick(data?.payload || data)}
                >
                  {chartRows.map((row, index) => (
                    <Cell
                      key={mode === "day" ? row.date : row.weekday || index}
                      fill={(mode === "day" ? row.weekend : row.weekday >= 6) ? "var(--ds-chart-5)" : "var(--ds-chart-1)"}
                    />
                  ))}
                  <LabelList
                    dataKey={mode === "day" ? "value" : "average"}
                    content={(props) => {
                      const { x, y, width, value, index } = props;
                      const row = chartRows[index];
                      if (!row) return null;
                      // Theo ngày: chỉ ghi số ở cột cao nhất; theo thứ: ghi ở mọi cột (design 6.4).
                      if (mode === "day" && (!dayVolume.peak || row.date !== dayVolume.peak.date)) return null;
                      if (mode === "day" && !(Number(value) > 0)) return null;
                      // Nhãn theo thứ: số nguyên khi tròn, một số thập phân khi lẻ (mockup nf(v, v%1?1:0)).
                      const labelText = mode === "weekday"
                        ? new Intl.NumberFormat("vi-VN", {
                            minimumFractionDigits: Number(value) % 1 ? 1 : 0,
                            maximumFractionDigits: Number(value) % 1 ? 1 : 0,
                          }).format(Number(value || 0))
                        : formatValue(value, metric);
                      return (
                        <text
                          x={x + width / 2}
                          y={y - 4}
                          textAnchor="middle"
                          style={{ fontSize: 11, fontWeight: 600, fill: "var(--ds-text-secondary)" }}
                        >
                          {labelText}
                        </text>
                      );
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <LegendSwatch className="bg-[color:var(--ds-chart-1)] opacity-85" />
              <span>Ngày làm việc</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <LegendSwatch className="bg-[color:var(--ds-chart-5)] opacity-85" />
              <span>Cuối tuần</span>
            </span>
            {mode === "day" ? (
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-0 w-4 border-t-2 border-dashed border-[color:var(--ds-chart-3)]" />
                <span>Trung bình ngày làm việc</span>
              </span>
            ) : null}
            {rightNote ? <span className="ml-auto font-medium text-[color:var(--ds-text-primary)]">{rightNote}</span> : null}
          </div>
        </>
      )}
      {dayVolume.truncated ? (
        <p className="mt-2 text-xs text-[color:var(--ds-text-muted)]">Hiển thị 92 ngày gần nhất của kỳ</p>
      ) : null}
    </section>
  );
}

export default DailyVolumeChart;
