import React, { useMemo } from "react";

import { RankedList } from "@/components/reporting/overview/RankedList.jsx";
import { rankStaff } from "@/components/reporting/overview/overviewMath.js";

// LeadingStaffPanel — bảng "Nhân viên dẫn đầu" (spec ui-refresh-2026 task 2.4):
// toggle Điểm KPI/Tờ khai + chọn số dòng (5/10/20/Tất cả), lựa chọn được lưu
// vào report preferences bởi cha. Click một dòng mở view nhân viên tương ứng.

const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });

const COUNT_OPTIONS = [
  { value: "5", label: "5 người" },
  { value: "10", label: "10 người" },
  { value: "20", label: "20 người" },
  { value: "all", label: "Tất cả" },
];

function countCompanies(staff) {
  if (Array.isArray(staff.companies)) return staff.companies.length;
  const keys = new Set();
  for (const row of staff.rows || []) {
    const key = row?.mst || row?.cong_ty;
    if (key) keys.add(key);
  }
  return keys.size;
}

function buildTooltip(staff) {
  const companies = countCompanies(staff);
  return {
    title: staff.name,
    lines: [
      { key: "team", text: `Tổ đội: ${staff.teamLabel || "Chưa gán"}` },
      { key: "decls", text: `Tờ khai: ${intFormat.format(staff.stats?.decls || 0)}` },
      { key: "kpi", text: `Điểm KPI: ${kpiFormat.format(staff.stats?.kpi || 0)}` },
      { key: "companies", text: `${companies} doanh nghiệp` },
    ],
  };
}

export function LeadingStaffPanel({ staffList = [], metric = "kpi", onMetricChange, count = 5, onCountChange, onSelectStaff }) {
  const rows = useMemo(() => {
    const ranked = rankStaff(staffList, { metric, count });
    return ranked.map((staff) => ({
      key: staff.key,
      name: staff.name,
      secondary: staff.teamLabel || null,
      value: metric === "decls" ? staff.stats?.decls || 0 : staff.stats?.kpi || 0,
      valueText: metric === "decls"
        ? intFormat.format(staff.stats?.decls || 0)
        : kpiFormat.format(staff.stats?.kpi || 0),
      raw: staff,
    }));
  }, [staffList, metric, count]);

  const handleCountChange = (event) => {
    const value = event.target.value;
    if (onCountChange) onCountChange(value === "all" ? "all" : Number(value));
  };

  const renderTooltip = useMemo(
    () => (row) => buildTooltip(row.raw || row),
    [],
  );

  return (
    <section
      aria-label="Nhân viên dẫn đầu"
      className="rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[color:var(--ds-text-primary)]" style={{ fontFamily: "var(--font-display)" }}>
          Nhân viên dẫn đầu
        </h2>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Chỉ số xếp hạng" className="flex rounded-[6px] border border-[color:var(--ds-border-subtle)] p-0.5">
            {[
              { key: "kpi", label: "Điểm KPI" },
              { key: "decls", label: "Tờ khai" },
            ].map((option) => {
              const active = metric === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onMetricChange && onMetricChange(option.key)}
                  className={`min-h-[24px] rounded-[5px] px-2 text-xs font-medium ${
                    active
                      ? "bg-[color:var(--ds-accent)] text-[color:var(--ds-text-inverse)]"
                      : "text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <select
            aria-label="Số người hiển thị"
            value={count === "all" ? "all" : String(count)}
            onChange={handleCountChange}
            className="min-h-[24px] rounded-[6px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-1.5 text-xs text-[color:var(--ds-text-primary)]"
          >
            {COUNT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
      </div>
      <RankedList
        rows={rows}
        onSelect={onSelectStaff ? (row) => onSelectStaff(row.raw) : undefined}
        renderTooltip={renderTooltip}
        emptyMessage="Chưa có nhân viên trong kỳ"
      />
    </section>
  );
}
