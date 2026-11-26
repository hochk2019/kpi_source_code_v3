import React from "react";

import { Eye, ChevronDown, Save } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { Switch } from "@/components/ui/switch.tsx";

const FIELD_CLASS =
  "h-9 w-full rounded-md border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 text-sm text-[color:var(--ds-text-primary)]";
const GROUP_LABEL =
  "text-[11px] font-semibold uppercase tracking-wide text-[color:var(--ds-text-muted)]";

/** Menu "Hiển thị" (bảng/thẻ, cột) + nút chính "Lưu chỉnh sửa". */
export default function DataImporterGridToolbarControls({
  viewMode = "table",
  onChangeViewMode,
  freezeColumnsEnabled = false,
  onChangeFreezeColumnsEnabled,
  effectiveCardColumns = 3,
  cardGridColumnOptions = [],
  onChangeCardGridColumns,
  canEdit = false,
  canSave = false,
  onSaveAll,
  onOpenColumnConfig,
}) {
  const saveTitle = canSave ? "Lưu tất cả chỉnh sửa" : "Chưa có thay đổi nào cần lưu";
  return (
    <>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="h-11 px-3 md:h-9"
            aria-label="Tuỳ chọn hiển thị"
          >
            <Eye className="h-4 w-4" aria-hidden />
            Hiển thị
            <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 space-y-3 p-3">
          <div className="space-y-1.5">
            <span className={GROUP_LABEL}>Kiểu xem</span>
            <div className="inline-flex rounded-md border border-[color:var(--ds-border-subtle)] p-0.5">
              {[
                { key: "table", label: "Bảng" },
                { key: "card", label: "Thẻ" },
              ].map((mode) => {
                const active = viewMode === mode.key;
                return (
                  <button
                    key={mode.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeViewMode?.(mode.key)}
                    className={`h-9 min-w-16 rounded px-3 text-xs font-medium transition ${
                      active
                        ? "bg-[color:var(--ds-accent)] text-white"
                        : "text-[color:var(--ds-text-muted)] hover:bg-[color:var(--ds-surface-muted)]"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          {viewMode === "table" ? (
            <label className="flex min-h-9 items-center justify-between gap-2 text-sm text-[color:var(--ds-text-primary)]">
              <span>Giữ cột cố định</span>
              <Switch
                checked={freezeColumnsEnabled}
                onCheckedChange={(value) => onChangeFreezeColumnsEnabled?.(value)}
              />
            </label>
          ) : null}

          {viewMode === "card" && cardGridColumnOptions.length > 0 ? (
            <label className="flex min-h-9 items-center justify-between gap-2 text-sm text-[color:var(--ds-text-primary)]">
              <span>Bố cục thẻ</span>
              <select
                className={`${FIELD_CLASS} w-28`}
                value={String(effectiveCardColumns)}
                onChange={(event) => onChangeCardGridColumns?.(event.target.value)}
              >
                {cardGridColumnOptions.map((option) => (
                  <option key={option} value={String(option)}>
                    {option === "auto" ? "Tự động" : `${option} cột`}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {onOpenColumnConfig ? (
            <button
              type="button"
              onClick={onOpenColumnConfig}
              className="text-xs font-medium text-[color:var(--ds-accent)] hover:underline"
            >
              Cấu hình cột hiển thị
            </button>
          ) : null}
        </PopoverContent>
      </Popover>

      {canEdit ? (
        <Button
          type="button"
          className="h-11 px-4 md:h-9"
          onClick={onSaveAll}
          disabled={!canSave}
          title={saveTitle}
          aria-label={saveTitle}
        >
          <Save className="h-4 w-4" aria-hidden />
          Lưu chỉnh sửa
        </Button>
      ) : null}
    </>
  );
}
