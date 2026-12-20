import React, { useMemo } from "react";

import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { RankedList } from "@/components/reporting/overview/RankedList.jsx";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import { rankStaff } from "@/components/reporting/overview/overviewMath.js";
import { buildDeclsDeltas, buildRankMoves } from "@/components/reporting/overview/rankModel.js";

// LeadingStaffPanel — bảng "Nhân viên dẫn đầu" (spec ui-refresh-2026 task 2.4, report-page-upgrade 6.2):
// toggle Điểm KPI/Tờ khai + chọn số dòng (Tự động/5/10/20/Tất cả), lựa chọn được lưu vào report
// preferences bởi cha. Click một dòng mở view nhân viên tương ứng.
// Chiều cao do CSS quyết định, không đo bằng JavaScript: từ 1024px panel nằm tuyệt đối trong ô lưới của cha
// (cao đúng bằng ô bên cạnh, không cao hơn). "Tự động": mỗi dòng cao 32px xếp cột, dòng nào không vừa
// tràn sang cột thứ hai bị overflow ẩn nên không bao giờ có dòng bị cắt nửa. Số cố định: danh sách cuộn trong ô.

const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });

const MAX_AUTO_ROWS = 30;

const COUNT_OPTIONS = [
  { value: "auto", label: "Tự động" },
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

function buildTooltip(staff, previousDecls) {
  const companies = countCompanies(staff);
  const lines = [
    { key: "team", text: `Tổ đội: ${staff.teamLabel || "Chưa gán"}` },
    { key: "decls", text: `Tờ khai: ${intFormat.format(staff.stats?.decls || 0)}` },
  ];
  if (Number.isFinite(previousDecls)) {
    lines.push({ key: "prevDecls", text: `Tờ khai kỳ trước: ${intFormat.format(previousDecls)}` });
  }
  lines.push(
    { key: "kpi", text: `Điểm KPI: ${kpiFormat.format(staff.stats?.kpi || 0)}` },
    { key: "companies", text: `${companies} doanh nghiệp` },
  );
  return { title: staff.name, lines };
}

export function LeadingStaffPanel({
  staffList = [],
  metric = "kpi",
  onMetricChange,
  count = "auto",
  onCountChange,
  onSelectStaff,
  previousStaff = null,
  onViewAll,
}) {
  const isAuto = count === "auto";

  const totalRanked = useMemo(() => rankStaff(staffList, { metric, count: "all" }).length, [staffList, metric]);
  const moves = useMemo(() => buildRankMoves(staffList, previousStaff), [staffList, previousStaff]);
  const deltas = useMemo(() => buildDeclsDeltas(staffList, previousStaff), [staffList, previousStaff]);
  const previousDecls = useMemo(() => {
    if (!Array.isArray(previousStaff)) return new Map();
    return new Map(
      previousStaff.filter((item) => item && item.key).map((item) => [item.key, Number(item.decls) || 0]),
    );
  }, [previousStaff]);

  const rows = useMemo(() => {
    const ranked = rankStaff(staffList, { metric, count: isAuto ? MAX_AUTO_ROWS : count });
    return ranked.map((staff) => {
      const delta = metric === "decls" ? deltas.get(staff.key) : null;
      const knownPrevious = previousDecls.has(staff.key) ? previousDecls.get(staff.key) : null;
      return {
        key: staff.key,
        name: staff.name,
        secondary: staff.teamLabel || null,
        value: metric === "decls" ? staff.stats?.decls || 0 : staff.stats?.kpi || 0,
        valueText: metric === "decls"
          ? intFormat.format(staff.stats?.decls || 0)
          : kpiFormat.format(staff.stats?.kpi || 0),
        move: metric === "kpi" && moves.has(staff.key) ? moves.get(staff.key) : undefined,
        delta: Number.isFinite(delta) ? delta : undefined,
        previousDecls: metric === "decls" && Number.isFinite(delta)
          ? (knownPrevious ?? 0)
          : undefined,
        raw: staff,
      };
    });
  }, [staffList, metric, count, isAuto, moves, deltas, previousDecls]);

  const handleCountChange = (event) => {
    const value = event.target.value;
    if (!onCountChange) return;
    onCountChange(value === "all" || value === "auto" ? value : Number(value));
  };

  const renderTooltip = useMemo(() => (row) => buildTooltip(row.raw || row, row.previousDecls), []);

  return (
    <section
      aria-label="Nhân viên dẫn đầu"
      data-testid="leading-staff-panel"
      className="flex flex-col rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3 lg:absolute lg:inset-0"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <PanelTitle title="Nhân viên dẫn đầu" caption="trong kỳ" />
        <div className="flex items-center gap-2">
          <SegmentedControl
            label="Chỉ số xếp hạng"
            value={metric}
            onChange={(next) => onMetricChange && onMetricChange(next)}
            options={[
              { value: "kpi", label: "Điểm KPI" },
              { value: "decls", label: "Tờ khai" },
            ]}
          />
          <select
            aria-label="Số nhân viên hiển thị"
            value={isAuto || count === "all" ? count : String(count)}
            onChange={handleCountChange}
            className="min-h-[24px] rounded-[6px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-1.5 text-xs text-[color:var(--ds-text-primary)]"
          >
            {COUNT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div
        data-testid="leading-staff-list"
        data-mode={isAuto ? "auto" : "fixed"}
        className={
          isAuto
            ? "h-48 min-h-0 lg:h-auto lg:flex-1"
            : "max-h-80 min-h-0 overflow-y-auto lg:max-h-none lg:flex-1"
        }
      >
        <RankedList
          rows={rows}
          compact={isAuto}
          className={isAuto ? "h-full flex-wrap content-start overflow-hidden" : ""}
          onSelect={onSelectStaff ? (row) => onSelectStaff(row.raw) : undefined}
          renderTooltip={renderTooltip}
          emptyMessage="Chưa có nhân viên trong kỳ"
        />
      </div>

      {onViewAll && totalRanked > 0 ? (
        <button
          type="button"
          onClick={onViewAll}
          className="mt-2 shrink-0 self-start rounded-[5px] px-1.5 py-1 text-xs font-medium text-[color:var(--ds-accent)] hover:bg-[color:var(--ds-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ds-accent)]"
        >
          Xem tất cả {totalRanked} nhân viên
        </button>
      ) : null}
    </section>
  );
}
