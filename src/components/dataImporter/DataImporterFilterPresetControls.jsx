import React from "react";

import { Bookmark, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";

const FIELD_CLASS =
  "h-9 w-full rounded-md border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 text-sm text-[color:var(--ds-text-primary)]";
const ACTION_CLASS =
  "inline-flex h-9 items-center justify-center rounded-md border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-3 text-xs font-medium text-[color:var(--ds-text-primary)] transition hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50";

/** Menu "Bộ lọc đã lưu": chọn/áp dụng/lưu/ghi đè/xoá/đồng bộ bộ lọc. */
export default function DataImporterFilterPresetControls({
  selectedPresetId = "",
  savedPresets = [],
  presetBusy = false,
  presetSaving = false,
  presetLoading = false,
  presetError = "",
  appliedPreset = null,
  appliedPresetUpdatedAt = "",
  onSelectPreset,
  onApplySelectedPreset,
  onSavePresetAsNew,
  onOverwriteSelectedPreset,
  onDeleteSelectedPreset,
  onRefreshPresetList,
  onClearPresetError,
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-3 md:h-9"
          aria-label="Bộ lọc đã lưu"
        >
          <Bookmark className="h-4 w-4" aria-hidden />
          Bộ lọc đã lưu{appliedPreset ? " •" : ""}
          <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 space-y-3 p-3">
        {presetError ? (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-md border border-[color:var(--ds-destructive)]/30 bg-[color:var(--ds-destructive)]/10 px-2 py-1.5 text-xs text-[color:var(--ds-destructive)]"
          >
            <span>Chưa tải được bộ lọc đã lưu. Tính năng này tạm thời chưa dùng được.</span>
            <button
              type="button"
              onClick={onClearPresetError}
              className="shrink-0 font-medium underline"
              title="Đóng"
            >
              Đóng
            </button>
          </div>
        ) : null}

        <label className="flex flex-col gap-1 text-xs text-[color:var(--ds-text-muted)]">
          <span>Bộ lọc đã lưu</span>
          <select
            value={selectedPresetId}
            onChange={(event) => onSelectPreset?.(event.target.value)}
            className={FIELD_CLASS}
          >
            <option value="">Chọn bộ lọc</option>
            {savedPresets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onApplySelectedPreset}
            disabled={!selectedPresetId || presetBusy}
            className={ACTION_CLASS}
          >
            Áp dụng
          </button>
          <button
            type="button"
            onClick={onSavePresetAsNew}
            disabled={presetBusy}
            className={ACTION_CLASS}
          >
            {presetSaving ? "Đang lưu…" : "Lưu bộ lọc mới"}
          </button>
          <button
            type="button"
            onClick={onRefreshPresetList}
            disabled={presetBusy}
            className={ACTION_CLASS}
          >
            {presetLoading ? "Đồng bộ…" : "Đồng bộ"}
          </button>
        </div>

        {selectedPresetId ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--ds-border-subtle)] pt-3">
            <button
              type="button"
              onClick={onOverwriteSelectedPreset}
              disabled={presetBusy}
              className={ACTION_CLASS}
            >
              Ghi đè
            </button>
            <button
              type="button"
              onClick={onDeleteSelectedPreset}
              disabled={presetBusy}
              className="inline-flex h-9 items-center justify-center rounded-md border border-[color:var(--ds-destructive)]/40 px-3 text-xs font-medium text-[color:var(--ds-destructive)] transition hover:bg-[color:var(--ds-destructive)]/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Xoá bộ lọc
            </button>
          </div>
        ) : null}

        {appliedPreset ? (
          <p className="text-xs text-[color:var(--ds-text-muted)]">
            Đang áp dụng:{" "}
            <span className="font-medium text-[color:var(--ds-text-primary)]">{appliedPreset.name}</span>
            {appliedPresetUpdatedAt ? ` • Cập nhật ${appliedPresetUpdatedAt}` : ""}
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
