import React from "react";
import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";

// R6 — doanh nghiệp phải sửa/huỷ tờ khai do lỗi khách hàng (spec report-adjustments-stats design mục 5):
// bấm tên mở danh sách tờ khai của doanh nghiệp đó trong kỳ. Phiếu không ghi doanh nghiệp gom cuối,
// không link được vì không có gì để tra.
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });

export function FaultCompaniesPanel({ companies, from, to }) {
  const rows = Array.isArray(companies) ? companies : [];
  return (
    <section className="flex min-h-0 flex-col rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3">
      <PanelTitle
        level={3}
        title="Doanh nghiệp phải sửa, huỷ do lỗi khách"
        caption="Theo số tờ khai ghi trên phiếu đã duyệt"
      />
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-[color:var(--ds-text-muted)]">Không có phiếu lỗi khách hàng nào trong kỳ.</p>
      ) : (
        <ul className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {rows.map((company) => {
            const href = company.taxCode || company.key !== "__none__"
              ? declarationsHref({ from, to, q: company.taxCode || company.name })
              : null;
            return (
              <li key={company.key} className="flex h-9 items-center gap-2 border-b border-[color:var(--ds-border-subtle)] last:border-0">
                {href && company.key !== "__none__" ? (
                  <a
                    href={href}
                    className="min-w-0 flex-1 truncate text-sm text-[color:var(--ds-text-primary)] hover:text-[color:var(--ds-primary)] hover:underline underline-offset-2"
                    title={company.name}
                  >
                    {company.name}
                  </a>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-sm text-[color:var(--ds-text-muted)]" title={company.name}>
                    {company.name}
                  </span>
                )}
                {company.taxCode ? (
                  <span className="shrink-0 text-xs tabular-nums text-[color:var(--ds-text-muted)]">{company.taxCode}</span>
                ) : null}
                <span className="w-20 shrink-0 text-right text-xs font-medium tabular-nums text-[color:var(--ds-text-secondary)]">
                  {intFormat.format(company.errors)} tờ khai
                </span>
                <span className="w-14 shrink-0 text-right text-xs tabular-nums text-[color:var(--ds-text-muted)]">
                  {intFormat.format(company.count)} phiếu
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default FaultCompaniesPanel;
