import React from "react";

import {
  AppDialogDescription,
  AppDialogHeader,
  AppDialogTitle,
} from "@/components/designSystem/primitives.jsx";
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
    <div className="flex min-h-0 flex-1 flex-col">
      <AppDialogHeader className="px-6 pb-3 pr-14 pt-6">
        <AppDialogTitle>{`Chi tiết nhân viên: ${staff.name || "—"}`}</AppDialogTitle>
        <AppDialogDescription>
          {`Tổ đội: ${staff.teamLabel || "Chưa gán tổ đội"}`}
        </AppDialogDescription>
      </AppDialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-2">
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
      </div>
    </div>
  );
}

export default ReportStaffDetailPanel;
