import React, { useMemo } from "react";
import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { RankedList } from "@/components/reporting/overview/RankedList.jsx";

// TopCompaniesPanel — bảng "Doanh nghiệp nhiều tờ khai nhất" (spec ui-refresh-2026 task 2.5):
// xếp theo số tờ khai trong kỳ, badge "mới" cho doanh nghiệp mới xuất hiện trong kỳ,
// tooltip MST + tỷ trọng kỳ + điểm KPI khi có. Click mở view nhân viên section
// "Theo doanh nghiệp" lọc theo MST (xử lý ở cha).
const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const pctFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const COUNT_OPTIONS = [
  { value: "5", label: "5 công ty" },
  { value: "10", label: "10 công ty" },
  { value: "20", label: "20 công ty" },
];

function buildTooltip(company, totalDecls) {
  const share = totalDecls > 0 ? (company.decls / totalDecls) * 100 : 0;
  const lines = [
    { key: "mst", text: `MST: ${company.mst}` },
    { key: "share", text: `Tỷ trọng kỳ: ${pctFormat.format(share)}%` },
  ];
  if (Number.isFinite(company.kpi)) {
    lines.push({ key: "kpi", text: `Điểm KPI: ${kpiFormat.format(company.kpi)}` });
  }
  return { title: company.name, lines };
}

export function TopCompaniesPanel({
  companies = [],
  totalDecls = 0,
  count = 5,
  onCountChange,
  onSelectCompany,
  caption = "trong kỳ",
  onViewAll,
  totalCount = 0,
}) {
  const rows = useMemo(() => {
    const limit = Number.isFinite(count) ? count : 5;
    return companies.slice(0, limit).map((company) => ({
      key: company.mst,
      name: company.name,
      badge: company.isNew ? "mới" : null,
      value: company.decls,
      valueText: intFormat.format(company.decls),
      raw: company,
    }));
  }, [companies, count]);

  const handleCountChange = (event) => {
    if (onCountChange) onCountChange(Number(event.target.value));
  };
  const renderTooltip = useMemo(
    () => (row) => buildTooltip(row.raw || row, totalDecls),
    [totalDecls],
  );

  return (
    <section
      aria-label="Doanh nghiệp nhiều tờ khai nhất"
      className="rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <PanelTitle title="Doanh nghiệp nhiều tờ khai nhất" caption={caption} />
        <select
          aria-label="Số công ty hiển thị"
          value={String(count)}
          onChange={handleCountChange}
          className="min-h-[24px] rounded-[6px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-1.5 text-xs text-[color:var(--ds-text-primary)]"
        >
          {COUNT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </div>
      <RankedList
        rows={rows}
        onSelect={onSelectCompany ? (row) => onSelectCompany(row.raw) : undefined}
        renderTooltip={renderTooltip}
        emptyMessage="Chưa có doanh nghiệp trong kỳ"
      />
      {onViewAll && totalCount > 0 ? (
        <button
          type="button"
          onClick={onViewAll}
          className="mt-2 shrink-0 self-start rounded-[5px] px-1.5 py-1 text-xs font-medium text-[color:var(--ds-accent)] hover:bg-[color:var(--ds-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ds-accent)]"
        >
          Xem tất cả {totalCount} doanh nghiệp
        </button>
      ) : null}
    </section>
  );
}
