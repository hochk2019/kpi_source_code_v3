import React from "react";

// Tiêu đề khối của view Tổng quan kèm chú thích kỳ (spec report-page-upgrade design mục 6, L8):
// chú thích là phần tử <small> đứng sau tiêu đề, không nằm trong tiêu đề nên tên tiêu đề giữ nguyên.
export function PanelTitle({ title, caption = "", level = 2, size = "sm", className = "" }) {
  const Heading = level === 3 ? "h3" : "h2";
  const sizeClass = size === "base" ? "text-base" : "text-sm";
  return (
    <div className={`flex min-w-0 flex-wrap items-baseline gap-x-2 ${className}`.trim()}>
      <Heading
        className={`${sizeClass} font-semibold text-[color:var(--ds-text-primary)]`}
        style={{ fontFamily: "var(--font-display)" }}
      >
        {title}
      </Heading>
      {caption ? <small className="text-xs text-[color:var(--ds-text-muted)]">{caption}</small> : null}
    </div>
  );
}

export default PanelTitle;
