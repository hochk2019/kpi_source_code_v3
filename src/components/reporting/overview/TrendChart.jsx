import React, { useEffect, useMemo, useState } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ReportTooltip } from "@/components/reporting/shared/ReportTooltip.jsx";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import { buildTrendChartRows, buildTrendTooltipLines, formatTrendValue } from "@/components/reporting/overview/overviewMath.js";

const METRIC_LABEL = { kpi: "điểm KPI", decls: "tờ khai" };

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

// Biểu đồ xu hướng 6 tháng của view Tổng quan (spec ui-refresh-2026 task 2.3):
// series hiện tại nét liền --ds-chart-1 2.5px, series cùng kỳ năm trước nét đứt --ds-text-muted,
// vùng mềm dưới đường hiện tại; toggle metric; "Xem dạng bảng" thay chart bằng table cùng số liệu.
// Animation chạy đúng một lần ở first paint (300ms), sau đó tắt; tắt hẳn khi reduced-motion.
export function TrendChart({ data = [] }) {
  const [metric, setMetric] = useState("kpi");
  const [viewMode, setViewMode] = useState("chart");
  const reducedMotion = useReducedMotion();

  // Animation chỉ ở first paint: sau 350ms khóa lại để hover/filter không chạy lại.
  const [firstPaint, setFirstPaint] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setFirstPaint(false), 350);
    return () => clearTimeout(timer);
  }, []);
  const animationActive = firstPaint && !reducedMotion;

  const rows = useMemo(() => buildTrendChartRows(data, metric), [data, metric]);

  if (!Array.isArray(data) || data.length === 0) {
    return (
      <section className="rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-4">
        <h3 className="text-base font-semibold text-[color:var(--ds-text-primary)]">Xu hướng 6 tháng</h3>
        <p className="mt-3 text-sm text-[color:var(--ds-text-muted)]">Chưa có dữ liệu để hiển thị biểu đồ xu hướng.</p>
      </section>
    );
  }

  const ariaLabel = `Xu hướng ${METRIC_LABEL[metric]} 6 tháng gần đây, có so sánh cùng kỳ năm trước`;
  const tableToggleClass =
    "rounded-[6px] border border-[color:var(--ds-border-subtle)] px-3 py-1 text-xs font-medium text-[color:var(--ds-text-secondary)] transition-colors hover:bg-[color:var(--ds-surface-muted)]";

  return (
    <section className="rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[color:var(--ds-text-primary)]">Xu hướng 6 tháng</h3>
        <div className="flex items-center gap-2">
          <SegmentedControl
            label="Chỉ số biểu đồ"
            value={metric}
            onChange={setMetric}
            options={[
              { value: "kpi", label: "Điểm KPI" },
              { value: "decls", label: "Tờ khai" },
            ]}
          />
          <button
            type="button"
            onClick={() => setViewMode(viewMode === "chart" ? "table" : "chart")}
            className={tableToggleClass}
          >
            {viewMode === "chart" ? "Xem dạng bảng" : "Xem biểu đồ"}
          </button>
        </div>
      </div>

      {viewMode === "table" ? (
        <div className="mt-4 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[color:var(--ds-border-subtle)] text-left text-xs text-[color:var(--ds-text-muted)]">
                <th scope="col" className="py-1.5 pr-4 font-medium">Tháng</th>
                <th scope="col" className="py-1.5 pr-4 font-medium text-right">{metric === "kpi" ? "Điểm KPI" : "Tờ khai"}</th>
                <th scope="col" className="py-1.5 font-medium text-right">Cùng kỳ năm trước</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.period} className="border-b border-[color:var(--ds-border-subtle)] last:border-b-0">
                  <td className="py-1.5 pr-4 text-[color:var(--ds-text-primary)]">{row.period}</td>
                  <td className="py-1.5 pr-4 text-right tabular-nums text-[color:var(--ds-text-primary)]">{formatTrendValue(row.value, metric)}</td>
                  <td className="py-1.5 text-right tabular-nums text-[color:var(--ds-text-muted)]">
                    {row.prevYear === null ? "—" : formatTrendValue(row.prevYear, metric)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 h-64 w-full" role="img" aria-label={ariaLabel}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }} accessibilityLayer>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ds-border-subtle)" />
              <XAxis dataKey="period" tickLine={false} axisLine={false} tickMargin={8} tick={{ fontSize: 12, fill: "var(--ds-text-muted)" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--ds-text-muted)" }} width={48} />
              <Tooltip
                cursor={{ stroke: "var(--ds-border-strong)" }}
                content={<ReportTooltip buildContent={(row) => buildTrendTooltipLines(row, metric)} />}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="none"
                fill="var(--ds-chart-1)"
                fillOpacity={0.12}
                isAnimationActive={animationActive}
                animationDuration={300}
              />
              <Line
                type="monotone"
                dataKey="value"
                name={metric === "kpi" ? "Điểm KPI" : "Tờ khai"}
                stroke="var(--ds-chart-1)"
                strokeWidth={2.5}
                dot={{ r: 3, fill: "var(--ds-chart-1)", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                isAnimationActive={animationActive}
                animationDuration={300}
              />
              <Line
                type="monotone"
                dataKey="prevYear"
                name="Cùng kỳ năm trước"
                stroke="var(--ds-text-muted)"
                strokeWidth={1.5}
                strokeDasharray="5 4"
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls
                isAnimationActive={animationActive}
                animationDuration={300}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
