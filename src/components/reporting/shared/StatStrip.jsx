import React from "react";

const TONE_CLASS = {
  up: "text-[color:var(--ds-success-text)]",
  down: "text-[color:var(--ds-destructive)]",
};

// Dải chỉ số chung (spec report-page-upgrade design mục 4): một dải có viền với gạch ngăn
// giữa các ô (giống KeyNumbersStrip), nhãn 12px sentence case, giá trị 18px đậm 600 tabular,
// dòng phụ 12px mờ. Ngữ nghĩa <dl>; gập xuống hàng ở bề ngang hẹp.
// items: [{ key, label, value, sub, title, tone }]
export function StatStrip({ items = [] }) {
  return (
    <dl className="flex flex-wrap overflow-hidden rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
      {(Array.isArray(items) ? items : []).map((item, index) => (
        <div
          key={item.key ?? item.label ?? index}
          title={item.title || undefined}
          className={`min-w-[8rem] flex-1 px-4 py-2.5 ${
            index > 0 ? "border-l border-[color:var(--ds-border-subtle)]" : ""
          }`}
        >
          <dt className="text-xs text-[color:var(--ds-text-muted)]">{item.label}</dt>
          <dd
            className={`text-lg font-semibold leading-[1.3] tabular-nums ${
              TONE_CLASS[item.tone] || "text-[color:var(--ds-text-primary)]"
            }`}
          >
            {item.value}
          </dd>
          {item.sub ? (
            <dd className="text-xs text-[color:var(--ds-text-muted)]">{item.sub}</dd>
          ) : null}
        </div>
      ))}
    </dl>
  );
}

export default StatStrip;
