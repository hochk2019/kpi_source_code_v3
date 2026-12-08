import React from "react";

import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";

const TONE_DOT = {
  up: "bg-[color:var(--ds-success-text)]",
  down: "bg-[color:var(--ds-destructive)]",
  warn: "bg-[color:var(--ds-warning-text)]",
  info: "bg-[color:var(--ds-info)]",
};

/**
 * "Nhận định trong kỳ" (spec report-page-upgrade design 6.3): danh sách nhận định tự sinh từ số liệu,
 * mỗi dòng có chấm màu theo sắc thái và, khi có đích, là nút chuyển sang view tương ứng.
 */
export function InsightsPanel({ insights = [], onOpen }) {
  return (
    <section
      aria-label="Nhận định trong kỳ"
      className="rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
    >
      <PanelTitle title="Nhận định trong kỳ" className="mb-2" />
      {insights.length === 0 ? (
        <p className="py-3 text-center text-xs text-[color:var(--ds-text-secondary)]">Chưa có nhận định nổi bật trong kỳ.</p>
      ) : (
        <ul className="space-y-1.5">
          {insights.map((item) => (
            <li key={item.id} data-testid={`insight-${item.id}`} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                data-tone={item.tone}
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE_DOT[item.tone] || TONE_DOT.info}`}
              />
              {item.target && onOpen ? (
                <button
                  type="button"
                  onClick={() => onOpen(item.target)}
                  className="min-w-0 text-left text-[13px] leading-5 text-[color:var(--ds-text-primary)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring)]"
                >
                  {item.text}
                </button>
              ) : (
                <span className="min-w-0 text-[13px] leading-5 text-[color:var(--ds-text-primary)]">{item.text}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default InsightsPanel;
