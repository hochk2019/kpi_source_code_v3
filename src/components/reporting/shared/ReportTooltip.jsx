import React from "react";

// Tooltip dùng chung cho mọi biểu đồ và danh sách xếp hạng của trang Báo cáo KPI
// (spec report-page-upgrade design mục 4): nền, viền, chữ lấy đúng token của từng giao diện,
// không đảo token và không dùng lớp `dark:`.
export function ReportTooltipBox({ title, lines }) {
  return (
    <div className="max-w-[260px] rounded-[8px] border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-raised)] px-2.5 py-2 text-[13px] leading-[1.4] shadow-[var(--ds-shadow-lg)]">
      <b className="mb-0.5 block font-semibold text-[color:var(--ds-text-primary)]">{title}</b>
      {(lines || []).map((line) => (
        <span key={line.key} className="block text-[color:var(--ds-text-secondary)]">
          {line.text}
        </span>
      ))}
    </div>
  );
}

// Adapter cho prop `content` của Recharts <Tooltip>.
// buildContent(row) nhận data point và trả { title, lines }.
export function ReportTooltip({ active, payload, buildContent }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const content = buildContent ? buildContent(row) : null;
  if (!content) return null;
  return <ReportTooltipBox title={content.title} lines={content.lines} />;
}

export default ReportTooltip;
