import React from "react";

import { X } from "lucide-react";
import DataImporterDuplicateWorkflowControls from "@/components/dataImporter/DataImporterDuplicateWorkflowControls.jsx";
import DataImporterFilterPresetControls from "@/components/dataImporter/DataImporterFilterPresetControls.jsx";
import DataImporterGridToolbarControls from "@/components/dataImporter/DataImporterGridToolbarControls.jsx";
import DataImporterQueryFilterControls from "@/components/dataImporter/DataImporterQueryFilterControls.jsx";
import DataImporterSelectionActions from "@/components/dataImporter/DataImporterSelectionActions.jsx";
import { SectionSurface } from "@/components/designSystem/shellPrimitives.tsx";

const CHECK_LABEL =
  "flex min-h-9 cursor-pointer items-center gap-2 rounded px-1 text-sm text-[color:var(--ds-text-primary)]";
const CHIP_CLASS =
  "inline-flex h-7 items-center gap-1.5 rounded-full border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] px-2.5 text-xs font-medium text-[color:var(--ds-text-primary)]";

export default function DataImporterListControlsPanel({
  mode = "saved",
  previewSource = null,
  total: _total = 0,
  pageSize: _pageSize = 20,
  query = "",
  visibleColumnCount: _visibleColumnCount = 0,
  totalBaseColumns: _totalBaseColumns = 0,
  selectionEnabled = false,
  queryFilterControlsProps = {},
  filterPresetControlsProps = null,
  duplicateWorkflowControlsProps = {},
  gridToolbarControlsProps = {},
  selectionActionsProps = {},
  toolsContent = null,
  onOpenColumnConfig,
}) {
  const isSyncPreview = mode === "preview" && previewSource === "sync";
  const qf = queryFilterControlsProps;
  const dup = duplicateWorkflowControlsProps;
  const grid = gridToolbarControlsProps;

  const extraFilterContent = (
    <>
      {typeof dup?.filterDuplicate11 !== "undefined" ? (
        <label className={CHECK_LABEL}>
          <input
            type="checkbox"
            checked={Boolean(dup.filterDuplicate11)}
            disabled={!dup.hasDuplicate11Rows}
            onChange={() => dup.onToggleDuplicateFilter?.()}
          />
          <span>Chỉ tờ khai trùng 11 số đầu</span>
        </label>
      ) : null}
      {typeof grid?.showDeletedRows !== "undefined" ? (
        <label className={CHECK_LABEL}>
          <input
            type="checkbox"
            checked={Boolean(grid.showDeletedRows)}
            onChange={() => grid.onToggleShowDeletedRows?.()}
          />
          <span>
            {grid.showDeletedRows
              ? "Ẩn bản ghi đã xóa"
              : `Hiện bản ghi đã xóa${grid.deletedRowsCount ? ` (${grid.deletedRowsCount})` : ""}`}
          </span>
        </label>
      ) : null}
    </>
  );
  const extraFilterActiveCount =
    (dup?.filterDuplicate11 ? 1 : 0) + (grid?.showDeletedRows ? 1 : 0);

  const chips = [];
  if (query) {
    chips.push({ id: "query", label: `Tìm: “${query}”`, onRemove: qf.onClearQuery });
  }
  const timeLabel =
    qf.searchRange?.from || qf.searchRange?.to
      ? `${qf.searchRange?.from || "…"} → ${qf.searchRange?.to || "…"}`
      : qf.datePreset && qf.datePreset !== "none"
        ? qf.dateRangePresets?.find((p) => p.key === qf.datePreset)?.label
        : null;
  if (timeLabel) {
    chips.push({ id: "time", label: `Thời gian: ${timeLabel}`, onRemove: qf.onClearSearchRange });
  }
  if (qf.filterNoStaff) {
    chips.push({
      id: "noStaff",
      label: "Chưa gán nhân viên",
      onRemove: () => qf.onFilterNoStaffChange?.(false),
    });
  }
  if (qf.filterNoTeam) {
    chips.push({
      id: "noTeam",
      label: "Chưa gán tổ đội",
      onRemove: () => qf.onFilterNoTeamChange?.(false),
    });
  }
  if (qf.filterNeedsReconcile) {
    chips.push({
      id: "needsReconcile",
      label: "Cần đối chiếu lại",
      onRemove: () => qf.onFilterNeedsReconcileChange?.(false),
    });
  }
  if (qf.coFilterActive) {
    chips.push({
      id: "co",
      label: "Đang lọc C/O",
      onRemove: () => qf.onCoFilterModeChange?.("all"),
    });
  }
  if (dup?.filterDuplicate11) {
    chips.push({
      id: "dup",
      label: "Chỉ tờ khai trùng 11 số đầu",
      onRemove: () => dup.onToggleDuplicateFilter?.(),
    });
  }
  if (grid?.showDeletedRows) {
    chips.push({
      id: "deleted",
      label: "Đang hiện bản ghi đã xóa",
      onRemove: () => grid.onToggleShowDeletedRows?.(),
    });
  }

  return (
    <SectionSurface aria-label="Điều khiển danh sách tờ khai" className="space-y-1 p-2.5 sm:space-y-2 sm:p-3">
      <form
        aria-label="Bộ lọc tờ khai import"
        className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-2"
        onSubmit={(event) => event.preventDefault()}
      >
        <DataImporterQueryFilterControls
          {...qf}
          extraFilterContent={extraFilterContent}
          extraFilterActiveCount={extraFilterActiveCount}
        />
        {filterPresetControlsProps ? (
          <DataImporterFilterPresetControls {...filterPresetControlsProps} />
        ) : null}

        <span className="ml-auto hidden rounded-full border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--ds-text-secondary)] sm:inline-flex">
          {mode === "saved" ? "Dữ liệu đã lưu" : isSyncPreview ? "Xem trước đồng bộ" : "Xem trước import"}
        </span>
        <DataImporterDuplicateWorkflowControls {...dup} extraToolsContent={toolsContent} />
        <DataImporterGridToolbarControls {...grid} onOpenColumnConfig={onOpenColumnConfig} />
      </form>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Bộ lọc đang áp dụng">
          <span className="text-xs text-[color:var(--ds-text-muted)]">Đang lọc:</span>
          {chips.map((chip) => (
            <span key={chip.id} className={CHIP_CLASS}>
              {chip.label}
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Gỡ bộ lọc ${chip.label}`}
                className="-mx-1 -my-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-[color:var(--ds-text-muted)] transition-colors hover:text-[color:var(--ds-text-primary)]"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => chips.forEach((chip) => chip.onRemove?.())}
            className="inline-flex min-h-8 items-center px-1 text-xs font-medium text-[color:var(--ds-accent)] hover:underline"
          >
            Xóa tất cả
          </button>
        </div>
      ) : null}

      {selectionEnabled ? <DataImporterSelectionActions {...selectionActionsProps} /> : null}
    </SectionSurface>
  );
}
