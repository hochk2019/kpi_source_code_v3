import React from "react";

// Tooltip dùng chung cho các biểu đồ Tổng quan (spec ui-refresh-2026 task 2.3, design 3):
// bề mặt tối theo token, chữ 13px, radius 8px, shadow lg.
// Token inversion: bg dùng --ds-text-primary (tối ở light mode, sáng ở dark mode)
// và chữ dùng --ds-surface-base, nên tooltip luôn tương phản với nền trang ở cả hai theme.

export function ChartTooltipBox({ title, lines }) {
  return (
    <div className="max-w-[260px] rounded-[8px] bg-[color:var(--ds-text-primary)] px-2.5 py-2 text-[13px] leading-[1.4] text-[color:var(--ds-surface-base)] shadow-[var(--ds-shadow-lg)]">
      <b className="mb-0.5 block font-semibold">{title}</b>
      {(lines || []).map((line) => (
        <span key={line.key} className="block text-[color:var(--ds-surface-muted)] dark:text-[color:var(--ds-text-secondary)]">
          {line.text}
        </span>
      ))}
    </div>
  );
}

// Adapter cho prop `content` của Recharts <Tooltip>.
// buildContent(row) nhận data point và trả { title, lines } — logic format nằm ở overviewMath.js.
export function ChartTooltip({ active, payload, buildContent }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const content = buildContent ? buildContent(row) : null;
  if (!content) return null;
  return <ChartTooltipBox title={content.title} lines={content.lines} />;
}
