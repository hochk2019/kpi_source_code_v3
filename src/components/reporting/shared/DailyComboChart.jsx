import React, { useMemo } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { ReportTooltip } from "@/components/reporting/shared/ReportTooltip.jsx";

const AXIS_TICK = { fontSize: 12, fill: "var(--ds-text-muted)" };
const MAX_DAYS = 92;

const intFmt = new Intl.NumberFormat("vi-VN");
const decimalFmt = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function shortDay(isoDate) {
  // "2026-11-05" -> "05/11" cho tick trục X.
  const parts = String(isoDate || "").slice(0, 10).split("-");
  if (parts.length !== 3) return String(isoDate || "");
  return `${parts[2]}/${parts[1]}`;
}

function buildTooltipContent(point) {
  if (!point) return null;
  return {
    title: `Ngày ${formatDisplayDate(point.date)}`,
    lines: [
      { key: "decls", text: `Tờ khai: ${intFmt.format(Number(point.decls) || 0)}` },
      { key: "kpi", text: `Điểm KPI: ${decimalFmt.format(Number(point.kpi) || 0)}` },
    ],
  };
}

function ComboLegend() {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-[2px] bg-[color:var(--ds-chart-1)] opacity-80" />
        <span>Tờ khai (cột, trục trái)</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="inline-block h-0.5 w-4 bg-[color:var(--ds-chart-3)]" />
        <span>Điểm KPI (đường, trục phải)</span>
      </span>
    </div>
  );
}

// Biểu đồ cột+đường theo ngày trong kỳ (spec report-page-upgrade design mục 4):
// cột = số tờ khai (trục trái, --ds-chart-1), đường = điểm KPI (trục phải, --ds-chart-3),
// không chấm — một quy ước cho cả trang. Kỳ dài hơn 92 ngày chỉ vẽ 92 ngày gần nhất
// kèm ghi chú. daily rỗng hoặc toàn 0: thông báo trống.
export function DailyComboChart({ daily = [], height = 210, animate = false }) {
  const rows = useMemo(() => {
    const list = Array.isArray(daily) ? daily : [];
    const sliced = list.length > MAX_DAYS ? list.slice(list.length - MAX_DAYS) : list;
    return sliced.map((entry) => ({
      ...entry,
      tick: shortDay(entry?.date),
    }));
  }, [daily]);

  const truncated = Array.isArray(daily) && daily.length > MAX_DAYS;
  const hasData = rows.some((entry) => (Number(entry?.decls) || 0) > 0 || (Number(entry?.kpi) || 0) > 0);

  if (!rows.length || !hasData) {
    return (
      <div>
        <p className="py-6 text-center text-sm text-[color:var(--ds-text-muted)]">Chưa có tờ khai trong kỳ</p>
      </div>
    );
  }

  return (
    <div>
      <div
        role="img"
        aria-label="Số tờ khai và điểm KPI theo ngày trong kỳ"
        style={{ height }}
        className="w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--ds-border-subtle)" />
            <XAxis dataKey="tick" tickLine={false} axisLine={false} tickMargin={8} tick={AXIS_TICK} interval="preserveStartEnd" />
            <YAxis yAxisId="left" tickLine={false} axisLine={false} tick={AXIS_TICK} width={40} allowDecimals={false} />
            <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} tick={AXIS_TICK} width={44} />
            <Tooltip
              cursor={{ fill: "var(--ds-surface-muted)", opacity: 0.5 }}
              content={<ReportTooltip buildContent={buildTooltipContent} />}
            />
            <Bar
              yAxisId="left"
              dataKey="decls"
              name="Tờ khai"
              fill="var(--ds-chart-1)"
              fillOpacity={0.8}
              radius={[2, 2, 0, 0]}
              maxBarSize={28}
              isAnimationActive={Boolean(animate)}
              animationDuration={500}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="kpi"
              name="Điểm KPI"
              stroke="var(--ds-chart-3)"
              strokeWidth={2.5}
              dot={false}
              isAnimationActive={Boolean(animate)}
              animationDuration={500}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ComboLegend />
      {truncated ? (
        <p className="mt-1 text-xs text-[color:var(--ds-text-muted)]">Hiển thị 92 ngày gần nhất của kỳ</p>
      ) : null}
    </div>
  );
}

export default DailyComboChart;
