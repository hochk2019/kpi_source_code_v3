import React from "react";

import { CalendarRange, ChevronDown, ListFilter } from "lucide-react";
import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";

const FIELD_CLASS =
  "h-9 w-full rounded-md border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 text-sm text-[color:var(--ds-text-primary)]";
const CHECK_LABEL =
  "flex min-h-9 cursor-pointer items-center gap-2 rounded px-1 text-sm text-[color:var(--ds-text-primary)]";
const GROUP_LABEL =
  "text-[11px] font-semibold uppercase tracking-wide text-[color:var(--ds-text-muted)]";

/**
 * Ô tìm kiếm + hai menu "Thời gian" và "Bộ lọc".
 * `extraFilterContent`: các lựa chọn lọc phụ (tờ khai trùng, bản ghi đã xóa) do panel truyền vào.
 */
export default function DataImporterQueryFilterControls({
  query = "",
  mainSearchHelpTextId,
  datePreset = "none",
  dateRangePresets = [],
  searchRange = { from: "", to: "" },
  filterNoStaff = false,
  filterNoTeam = false,
  coFilterMode = "all",
  coFilterMin = 0,
  coFilterActive = false,
  coFilterMatches = 0,
  coFilterOptions = [],
  onQueryChange,
  onClearQuery,
  onDatePresetChange,
  onSearchRangeFromChange,
  onSearchRangeToChange,
  onClearSearchRange,
  onFilterNoStaffChange,
  onFilterNoTeamChange,
  onCoFilterModeChange,
  onCoFilterMinChange,
  extraFilterContent = null,
  extraFilterActiveCount = 0,
}) {
  const timeActive =
    (datePreset && datePreset !== "none") || Boolean(searchRange?.from) || Boolean(searchRange?.to);
  const activeFilterCount =
    (filterNoStaff ? 1 : 0) + (filterNoTeam ? 1 : 0) + (coFilterActive ? 1 : 0) + extraFilterActiveCount;

  return (
    <>
      <div className="w-full min-w-[220px] max-w-[420px] flex-1 sm:w-auto">
        <SearchField
          label="Tìm nhanh danh sách tờ khai"
          hideLabel
          value={query}
          onChange={(event) => onQueryChange?.(event.target.value)}
          onClear={onClearQuery}
          placeholder="Tìm nhanh (Số TK / MST / Công ty / Nhân viên / Tổ đội)"
          aria-describedby={mainSearchHelpTextId}
        />
        <span id={mainSearchHelpTextId} className="sr-only">
          Nhập từ khóa để tìm nhanh theo Số tờ khai, mã số thuế, tên doanh nghiệp, nhân viên hoặc tổ đội phụ trách.
        </span>
      </div>

      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="h-11 px-3 md:h-9"
            aria-label="Lọc theo khoảng thời gian"
          >
            <CalendarRange className="h-4 w-4" aria-hidden />
            Thời gian{timeActive ? " •" : ""}
            <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-3 p-3">
          <div className="space-y-1.5">
            <span className={GROUP_LABEL}>Khoảng thời gian</span>
            <select
              aria-label="Chọn nhanh khoảng thời gian"
              className={FIELD_CLASS}
              value={datePreset}
              onChange={(event) => onDatePresetChange?.(event.target.value)}
            >
              {dateRangePresets.map((preset) => (
                <option key={preset.key} value={preset.key}>
                  {preset.label}
                </option>
              ))}
              <option value="custom">Tự chọn</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex flex-1 flex-col gap-1 text-xs text-[color:var(--ds-text-muted)]">
              <span>Từ ngày</span>
              <input
                type="date"
                value={searchRange?.from || ""}
                onChange={(event) => onSearchRangeFromChange?.(event.target.value)}
                className={FIELD_CLASS}
              />
            </label>
            <label className="flex flex-1 flex-col gap-1 text-xs text-[color:var(--ds-text-muted)]">
              <span>Đến ngày</span>
              <input
                type="date"
                value={searchRange?.to || ""}
                onChange={(event) => onSearchRangeToChange?.(event.target.value)}
                className={FIELD_CLASS}
              />
            </label>
          </div>
          {searchRange?.from || searchRange?.to ? (
            <button
              type="button"
              onClick={onClearSearchRange}
              className="text-xs font-medium text-[color:var(--ds-accent)] hover:underline"
            >
              Xóa lọc ngày
            </button>
          ) : null}
        </PopoverContent>
      </Popover>

      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="h-11 px-3 md:h-9"
            aria-label="Bộ lọc tờ khai"
          >
            <ListFilter className="h-4 w-4" aria-hidden />
            Bộ lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-3 p-3">
          <div className="space-y-1">
            <span className={GROUP_LABEL}>Điều kiện lọc</span>
            <label className={CHECK_LABEL}>
              <input
                type="checkbox"
                checked={filterNoStaff}
                onChange={(event) => onFilterNoStaffChange?.(event.target.checked)}
              />
              <span>Chưa gán nhân viên</span>
            </label>
            <label className={CHECK_LABEL}>
              <input
                type="checkbox"
                checked={filterNoTeam}
                onChange={(event) => onFilterNoTeamChange?.(event.target.checked)}
              />
              <span>Chưa gán tổ đội</span>
            </label>
            {extraFilterContent}
          </div>
          <div className="space-y-2 border-t border-[color:var(--ds-border-subtle)] pt-3">
            <label className="flex flex-col gap-1 text-xs text-[color:var(--ds-text-muted)]">
              <span>Lọc C/O</span>
              <select
                value={coFilterMode}
                onChange={(event) => onCoFilterModeChange?.(event.target.value)}
                className={FIELD_CLASS}
              >
                {coFilterOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {coFilterMode === "min" ? (
              <label className="flex items-center gap-2 text-xs text-[color:var(--ds-text-muted)]">
                <span>Tối thiểu dòng C/O</span>
                <input
                  type="number"
                  min={0}
                  className={`${FIELD_CLASS} w-20`}
                  value={coFilterMin}
                  onChange={(event) => onCoFilterMinChange?.(event.target.value)}
                />
              </label>
            ) : null}
            {coFilterActive ? (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Đáp ứng C/O: {coFilterMatches} tờ khai
              </p>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
