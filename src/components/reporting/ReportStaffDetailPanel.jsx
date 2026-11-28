import React from "react";
import { X } from "lucide-react";

import { StaffDetailCard } from "@/components/reporting/StaffDetailCard.jsx";
import { DEFAULT_DETAIL_PAGE_SIZE } from "@/components/reporting/reportingDetailUtils.js";

const COLUMN_VISIBILITY_OPTIONS = [
  { key: "items", label: "Mục hàng" },
  { key: "licenses", label: "Số giấy phép" },
  { key: "co", label: "Tờ khai C/O" },
  { key: "coLines", label: "Dòng C/O" },
  { key: "licenseCodes", label: "Mã giấy phép" },
];

function ColumnVisibilityControls({ visibleColumns, onToggleColumnVisibility }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-[color:var(--ds-text-secondary)]">
      <span className="font-semibold text-[color:var(--ds-text-primary)]">Cột báo cáo</span>
      {COLUMN_VISIBILITY_OPTIONS.map((option) => {
        const checked = visibleColumns[option.key] !== false;
        return (
          <label
            key={option.key}
            className="flex cursor-pointer items-center gap-1 rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]"
          >
            <input
              type="checkbox"
              className="h-3 w-3"
              checked={checked}
              onChange={() => onToggleColumnVisibility?.(option.key)}
            />
            <span>{option.label}</span>
          </label>
        );
      })}
      <span className="w-full text-[11px] text-[color:var(--ds-text-muted)]">
        Ẩn/hiện áp dụng cho bảng chi tiết và bảng công ty.
      </span>
    </div>
  );
}

export function ReportStaffDetailPanel({
  staff,
  onClose,
  canExport = true,
  exportDisabledReason = "",
  onExport,
  exporting = false,
  columnVisibility = {},
  onToggleColumnVisibility,
  detailPageSize = DEFAULT_DETAIL_PAGE_SIZE,
  detailPageSizeMode = "preset",
  detailPageSizeCustomInput = "",
  onDetailPageSizeChange,
  onDetailPageSizeCustomInputChange,
}) {
  if (!staff) return null;

  return (
    <aside
      aria-label="Chi tiết nhân viên"
      className="min-w-0 shrink-0 border-t border-[color:var(--ds-border-subtle)] pt-4 lg:w-[24rem] lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0 xl:w-[28rem]"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[color:var(--ds-text-primary)]">Chi tiết nhân viên</p>
          <p className="truncate text-xs text-[color:var(--ds-text-muted)]" title={`${staff.name || ""} — ${staff.teamLabel || ""}`}>
            {staff.name || "—"} — {staff.teamLabel || "Chưa gán tổ đội"}
          </p>
        </div>
        <button
          type="button"
          aria-label="Đóng panel chi tiết"
          onClick={onClose}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border border-[color:var(--ds-border-subtle)] text-[color:var(--ds-text-secondary)] transition-colors hover:bg-[color:var(--ds-surface-muted)] hover:text-[color:var(--ds-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] lg:h-8 lg:w-8"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <ColumnVisibilityControls
        visibleColumns={columnVisibility}
        onToggleColumnVisibility={onToggleColumnVisibility}
      />

      <StaffDetailCard
        staff={staff}
        canExport={canExport}
        exportDisabledReason={exportDisabledReason}
        onExport={onExport}
        exporting={exporting}
        visibleColumns={columnVisibility}
        detailPageSize={detailPageSize}
        detailPageSizeMode={detailPageSizeMode}
        detailPageSizeCustomInput={detailPageSizeCustomInput}
        onDetailPageSizeChange={onDetailPageSizeChange}
        onDetailPageSizeCustomInputChange={onDetailPageSizeCustomInputChange}
      />
    </aside>
  );
}

export default ReportStaffDetailPanel;
