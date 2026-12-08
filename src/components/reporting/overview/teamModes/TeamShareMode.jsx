import React, { useState } from "react";

import { ReportTooltipBox } from "@/components/reporting/shared/ReportTooltip.jsx";
import { buildDonutSegments } from "@/components/reporting/overview/teamShareModel.js";

// Chế độ "Tỷ trọng" của "Điểm KPI theo tổ đội" (spec report-page-upgrade design 6.2, L12, D10):
// hai vòng tròn cạnh nhau (điểm KPI và số tờ khai) chung một bảng chú giải. Rê chuột hoặc focus vào
// một dòng chú giải hay một đoạn vòng thì tổ đó giữ nguyên độ đậm ở cả hai vòng, các tổ khác còn 0,3
// (chỉ opacity, 150ms).

const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const shareFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const RADIUS = 48;
const STROKE = 18;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const colorOf = (colorIndex) =>
  colorIndex === null || colorIndex === undefined ? "var(--ds-border-strong)" : `var(--ds-chart-${(colorIndex % 5) + 1})`;

function Donut({ id, rows, valueOf, shareOf, centerValue, caption, ariaLabel, metricLabel, formatValue, hoveredKey, onHover, animate = false }) {
  const [tip, setTip] = useState(null);
  const drawn = rows.filter((row) => valueOf(row) !== null);
  const segments = buildDonutSegments(drawn.map(valueOf));

  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg
        data-testid={`team-share-donut-${id}`}
        role="img"
        aria-label={ariaLabel}
        viewBox="0 0 120 120"
        className={animate ? "h-full w-full report-grow" : "h-full w-full"}
      >
        <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="var(--ds-surface-muted)" strokeWidth={STROKE} />
        {drawn.map((row, index) => {
          const segment = segments[index];
          if (!segment || segment.length <= 0) return null;
          const dimmed = hoveredKey !== null && hoveredKey !== row.key;
          return (
            <circle
              key={row.key}
              data-testid={`donut-${id}-seg-${row.key}`}
              cx="60"
              cy="60"
              r={RADIUS}
              fill="none"
              stroke={colorOf(row.colorIndex)}
              strokeWidth={STROKE}
              strokeDasharray={`${segment.length * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={-segment.start * CIRCUMFERENCE}
              transform="rotate(-90 60 60)"
              tabIndex={0}
              aria-label={`${row.name}: ${formatValue(valueOf(row))} ${metricLabel}, ${shareFormat.format(shareOf(row))}%`}
              style={{ opacity: dimmed ? 0.3 : 1, transition: "opacity 150ms" }}
              onMouseEnter={() => {
                onHover(row.key);
                setTip(row);
              }}
              onMouseLeave={() => {
                onHover(null);
                setTip(null);
              }}
              onFocus={() => {
                onHover(row.key);
                setTip(row);
              }}
              onBlur={() => {
                onHover(null);
                setTip(null);
              }}
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-[24px] flex flex-col items-center justify-center rounded-full bg-[color:var(--ds-surface-card)]">
        <span
          className="text-base font-semibold leading-5 text-[color:var(--ds-text-primary)]"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {centerValue}
        </span>
        <span className="text-[11px] leading-4 text-[color:var(--ds-text-muted)]">{caption}</span>
      </div>
      {tip ? (
        <div className="pointer-events-none absolute left-1/2 top-full z-30 mt-1 -translate-x-1/2">
          <ReportTooltipBox
            title={tip.name}
            lines={[
              { key: "value", text: `${metricLabel}: ${formatValue(valueOf(tip))}` },
              { key: "share", text: `Tỷ trọng: ${shareFormat.format(shareOf(tip))}%` },
            ]}
          />
        </div>
      ) : null}
    </div>
  );
}

export function TeamShareMode({ shares, onSelectTeam, animate = false }) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const { rows, kpiTotal, declTotal } = shares;

  if (rows.length === 0 || (kpiTotal <= 0 && declTotal <= 0)) {
    return (
      <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">Chưa có điểm KPI trong kỳ</p>
    );
  }

  const dimmedClass = (key) => (hoveredKey !== null && hoveredKey !== key ? "opacity-30" : "opacity-100");
  const rowButton =
    "flex w-full min-h-[24px] items-center gap-2 rounded-[6px] px-2 py-1 text-left hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring)]";
  const numberCell = "px-2 py-1 text-right text-[13px] tabular-nums";

  return (
    <div className="flex flex-col items-center gap-4 px-1 py-2 xl:flex-row xl:items-start">
      <div className="flex shrink-0 items-start gap-4">
        <Donut
          id="kpi"
          rows={rows}
          valueOf={(row) => row.kpi}
          shareOf={(row) => row.kpiShare}
          centerValue={kpiFormat.format(kpiTotal)}
          caption="Tổng điểm"
          ariaLabel="Biểu đồ tròn tỷ trọng điểm KPI theo tổ đội"
          metricLabel="Điểm KPI"
          formatValue={(value) => kpiFormat.format(value)}
          hoveredKey={hoveredKey}
          onHover={setHoveredKey}
          animate={animate}
        />
        <Donut
          id="decls"
          rows={rows}
          valueOf={(row) => row.decls}
          shareOf={(row) => row.declShare}
          centerValue={intFormat.format(declTotal)}
          caption="Tổng tờ khai"
          ariaLabel="Biểu đồ tròn tỷ trọng tờ khai theo tổ đội"
          metricLabel="Tờ khai"
          formatValue={(value) => intFormat.format(value)}
          hoveredKey={hoveredKey}
          onHover={setHoveredKey}
          animate={animate}
        />
      </div>
      <table className="w-full min-w-0 flex-1 text-sm">
        <thead>
          <tr className="text-left text-xs text-[color:var(--ds-text-muted)]">
            <th scope="col" className="px-2 py-1 font-medium">Tổ đội</th>
            <th scope="col" className="px-2 py-1 text-right font-medium">Điểm KPI</th>
            <th scope="col" className="px-2 py-1 text-right font-medium">Tỷ trọng</th>
            <th scope="col" className="px-2 py-1 text-right font-medium">Tờ khai</th>
            <th scope="col" className="px-2 py-1 text-right font-medium">Tỷ trọng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const content = (
              <>
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: colorOf(row.colorIndex) }}
                />
                <span data-testid="team-share-legend-name" className="min-w-0 flex-1 truncate text-[13px] font-medium text-[color:var(--ds-text-primary)]">
                  {row.name}
                </span>
                {row.countOnly ? (
                  <span className="shrink-0 rounded-full bg-[color:var(--ds-surface-muted)] px-1.5 text-[10px] font-semibold leading-4 text-[color:var(--ds-text-secondary)]">
                    Quản lý
                  </span>
                ) : null}
              </>
            );
            return (
              <tr
                key={row.key}
                data-testid={`team-share-row-${row.key}`}
                className={`transition-opacity duration-150 ${dimmedClass(row.key)}`}
                onMouseEnter={() => setHoveredKey(row.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onFocus={() => setHoveredKey(row.key)}
                onBlur={() => setHoveredKey(null)}
              >
                <td className="p-0">
                  {onSelectTeam ? (
                    <button type="button" className={rowButton} onClick={() => onSelectTeam(row.raw)}>
                      {content}
                    </button>
                  ) : (
                    <div className={rowButton}>{content}</div>
                  )}
                </td>
                <td className={`${numberCell} text-[color:var(--ds-text-primary)]`}>
                  {row.kpi === null ? "—" : kpiFormat.format(row.kpi)}
                </td>
                <td className={`${numberCell} text-[color:var(--ds-text-muted)]`}>
                  {row.kpiShare === null ? "—" : `${shareFormat.format(row.kpiShare)}%`}
                </td>
                <td className={`${numberCell} text-[color:var(--ds-text-primary)]`}>{intFormat.format(row.decls)}</td>
                <td className={`${numberCell} text-[color:var(--ds-text-muted)]`}>{shareFormat.format(row.declShare)}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
