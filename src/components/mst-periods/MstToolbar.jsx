import React from "react";

import { ChevronDown, ListFilter, Rows3, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { SearchField } from "@/components/designSystem/shellPrimitives.tsx";
import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";

const copy = MST_PERIODS_COPY;

// Thanh công cụ một hàng (design 6.5): tìm kiếm trước, bộ lọc trong popover, tuỳ chọn hiển thị;
// không card bao quanh. "Thêm MST" đã sống ở D4; menu "Công cụ" đến ở D6.

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

const LABEL_CLASS = "flex flex-col gap-1 text-xs font-medium text-ds-text-secondary";

function FilterSelect({ id, label, value, onChange, options }) {
  return (
    <label htmlFor={id} className={LABEL_CLASS}>
      <span>{label}</span>
      <select id={id} className={SELECT_CLASS} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value || "__all"} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function MstToolbar({
  query,
  onQueryChange,
  filters,
  onFilterChange,
  staffOptions = [],
  teamOptions = [],
  pageSize,
  onPageSizeChange,
  canEdit = true,
  onAddMst,
  onToolAction,
}) {
  const activeFilterCount = [filters.staff, filters.team, filters.origin, filters.changed].filter(Boolean).length;

  const allOption = { value: "", label: copy.filters.all };
  // Nếu giá trị staff đang lọc không nằm trong danh sách tên từ dữ liệu (vd: tên chính từ link
  // Tổ đội trong khi MST lưu tên gọi khác), vẫn đưa vào options để select hiển thị đúng thay vì
  // rơi về "Tất cả" gây hiểu nhầm là không có lọc.
  const staffSelectOptions = [
    allOption,
    ...(filters.staff && !staffOptions.includes(filters.staff) ? [{ value: filters.staff, label: filters.staff }] : []),
    ...staffOptions.map((name) => ({ value: name, label: name })),
  ];
  const teamSelectOptions = [allOption, ...teamOptions.map((name) => ({ value: name, label: name }))];
  const originOptions = [
    allOption,
    { value: "import", label: copy.filters.originValues.import },
    { value: "manual", label: copy.filters.originValues.manual },
  ];
  const changedOptions = [
    allOption,
    { value: "7", label: copy.filters.changedValues[7] },
    { value: "30", label: copy.filters.changedValues[30] },
  ];

  return (
    <div className="mt-1 mb-1 flex flex-wrap items-center gap-2" data-testid="mst-toolbar">
      <SearchField
        label={copy.search.placeholder}
        hideLabel
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        onClear={() => onQueryChange("")}
        placeholder={copy.search.placeholder}
        className="w-full max-w-xs"
      />

      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="h-9 px-3">
            <ListFilter className="h-4 w-4" aria-hidden />
            {copy.toolbar.filters}
            {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-3 p-3">
          <FilterSelect
            id="mst-filter-staff"
            label={copy.filters.staff}
            value={filters.staff}
            onChange={(value) => onFilterChange({ staff: value })}
            options={staffSelectOptions}
          />
          <FilterSelect
            id="mst-filter-team"
            label={copy.filters.team}
            value={filters.team}
            onChange={(value) => onFilterChange({ team: value })}
            options={teamSelectOptions}
          />
          <FilterSelect
            id="mst-filter-origin"
            label={copy.filters.origin}
            value={filters.origin}
            onChange={(value) => onFilterChange({ origin: value })}
            options={originOptions}
          />
          <FilterSelect
            id="mst-filter-changed"
            label={copy.filters.changedWithin}
            value={filters.changed}
            onChange={(value) => onFilterChange({ changed: value })}
            options={changedOptions}
          />
        </PopoverContent>
      </Popover>

      {filters.staff ? (
        <span
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-ds-accent bg-ds-accent-soft px-2.5 text-sm text-ds-text-primary"
          data-testid="mst-staff-filter-chip"
        >
          {copy.filters.staff}: <strong className="font-semibold">{filters.staff}</strong>
          <button
            type="button"
            className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-current opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent-ring"
            aria-label={`Xóa lọc nhân viên ${filters.staff}`}
            onClick={() => onFilterChange({ staff: "" })}
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </span>
      ) : null}

      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" className="h-9 px-3">
            <Rows3 className="h-4 w-4" aria-hidden />
            {copy.toolbar.display}
            <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56 p-3">
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-ds-text-secondary">{copy.display.pageSizeLabel}</legend>
            <div className="flex flex-col gap-1.5">
              {PAGE_SIZE_OPTIONS.map((size) => (
                <label key={size} className="flex items-center gap-2 text-sm text-ds-text-primary">
                  <input
                    type="radio"
                    name="mst-page-size"
                    checked={pageSize === size}
                    onChange={() => onPageSizeChange(size)}
                  />
                  <span>{fillCopyTemplate(copy.display.rowsOption, { n: size })}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </PopoverContent>
      </Popover>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" className="h-9 px-3">
            <Wrench className="h-4 w-4" aria-hidden />
            {copy.toolbar.tools}
            <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {canEdit ? (
            <DropdownMenuItem onSelect={() => onToolAction?.("import")}>{copy.tools.importExcel}</DropdownMenuItem>
          ) : null}
          {canEdit ? <DropdownMenuSeparator /> : null}
          <DropdownMenuItem onSelect={() => onToolAction?.("export-xlsx-filtered")}>
            {copy.tools.exportExcelFiltered}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onToolAction?.("export-xlsx-all")}>
            {copy.tools.exportExcelAll}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onToolAction?.("export-csv-filtered")}>
            {copy.tools.exportCsvFiltered}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onToolAction?.("export-csv-all")}>
            {copy.tools.exportCsvAll}
          </DropdownMenuItem>
          {canEdit ? <DropdownMenuSeparator /> : null}
          {canEdit ? (
            <DropdownMenuItem onSelect={() => onToolAction?.("scan")}>{copy.tools.scan}</DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      {canEdit ? (
        <Button type="button" className="ml-auto h-9 px-3" onClick={() => onAddMst?.()}>
          {copy.toolbar.addMst}
        </Button>
      ) : null}
    </div>
  );
}
