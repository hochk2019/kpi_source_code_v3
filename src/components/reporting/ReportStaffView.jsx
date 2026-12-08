import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

import {
  AppDialog,
  AppDialogContent,
} from "@/components/designSystem/primitives.jsx";
import { normalizeName } from "@/lib/store.js";
import {
  DETAIL_PAGE_SIZE_OPTIONS,
  formatDecimal as fallbackFormatDecimal,
  formatInt as fallbackFormatInt,
  getSegmentedButtonClass,
} from "@/components/reporting/reportingDetailUtils.js";
import { sortRows } from "@/components/reporting/sortRows.js";
import { ReportStaffDetailPanel } from "@/components/reporting/ReportStaffDetailPanel.jsx";
import {
  COMPANY_TABLE_SORT_KEYS,
  DEFAULT_STAFF_SORT,
  STAFF_TABLE_SORT_KEYS,
  buildCompanyRows,
  buildStaffRows,
  buildStaffTotals,
  filterCompanyRows,
  filterStaffRows,
} from "@/components/reporting/staffViewModel.js";

const DEFAULT_TABLE_PAGE_SIZE = 50;
const MAX_TABLE_PAGE_SIZE = 500;

const STAFF_COLUMNS = [
  { key: "name", label: "Nhân viên", align: "left", type: "text" },
  { key: "team", label: "Tổ đội", align: "left", type: "text" },
  { key: "decls", label: "Tờ khai", align: "right", type: "number" },
  { key: "items", label: "Mục hàng", align: "right", type: "number" },
  { key: "kpi", label: "Điểm KPI", align: "right", type: "number" },
  { key: "adjust", label: "Cộng trừ", align: "right", type: "number" },
  { key: "total", label: "Tổng điểm", align: "right", type: "number" },
  { key: "companies", label: "Doanh nghiệp", align: "right", type: "number" },
];

const COMPANY_COLUMNS = [
  { key: "cong_ty", label: "Doanh nghiệp", align: "left", type: "text" },
  { key: "mst", label: "MST", align: "left", type: "text" },
  { key: "staff", label: "Nhân viên phụ trách", align: "left", type: "text" },
  { key: "decls", label: "Tờ khai", align: "right", type: "number" },
  { key: "kpi", label: "Điểm KPI", align: "right", type: "number" },
  { key: "isNew", label: "Mới", align: "left", type: "number" },
];

function clampPageSize(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return Math.max(1, Math.min(MAX_TABLE_PAGE_SIZE, Math.round(numeric)));
}

// Phân trang cục bộ cho một bảng. Mặc định 50 dòng theo spec; control preset/custom
// bám pattern của StaffDetailCard/TeamDetailCard nhưng state không lưu preference.
function useTablePagination(rows, resetKey) {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [pageSizeMode, setPageSizeMode] = useState("preset");
  const [customInput, setCustomInput] = useState("");

  const rowCount = rows.length;
  const totalPages = Math.max(1, Math.ceil(rowCount / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const start = rowCount === 0 ? 0 : currentPage * pageSize + 1;
  const chunk = rows.slice(currentPage * pageSize, currentPage * pageSize + pageSize);
  const end = rowCount === 0 ? 0 : start + chunk.length - 1;

  useEffect(() => {
    setPage(0);
  }, [resetKey]);

  useEffect(() => {
    if (page > totalPages - 1) {
      setPage(totalPages - 1);
    }
  }, [page, totalPages]);

  const handlePageSizeChange = (event) => {
    const raw = event?.target?.value;
    if (raw === "custom") {
      const nextInput = customInput && Number(customInput) > 0 ? customInput : String(pageSize);
      setPageSizeMode("custom");
      setCustomInput(nextInput);
      const normalized = clampPageSize(nextInput);
      if (normalized) {
        setPageSize(normalized);
        setPage(0);
      }
      return;
    }

    const normalized = clampPageSize(raw);
    if (!normalized) return;
    setPageSizeMode("preset");
    setPageSize(normalized);
    setCustomInput("");
    setPage(0);
  };

  const handleCustomInputChange = (event) => {
    const raw = event?.target?.value ?? "";
    setPageSizeMode("custom");
    setCustomInput(raw);
    const normalized = clampPageSize(raw);
    if (normalized) {
      setPageSize(normalized);
      setPage(0);
    }
  };

  return {
    chunk,
    rowCount,
    start,
    end,
    currentPage,
    totalPages,
    pageSize,
    pageSizeMode,
    customInput,
    setPage,
    handlePageSizeChange,
    handleCustomInputChange,
  };
}

function firstDirectionForColumn(column) {
  return column.type === "text" ? "asc" : "desc";
}

function SortableHeader({ column, sort, onSortChange }) {
  const active = sort?.key === column.key;
  const ariaSort = active ? (sort.direction === "asc" ? "ascending" : "descending") : "none";

  const handleClick = () => {
    const direction = active
      ? (sort.direction === "desc" ? "asc" : "desc")
      : firstDirectionForColumn(column);
    onSortChange?.({ key: column.key, direction });
  };

  return (
    <th
      aria-sort={ariaSort}
      className={`px-3 py-2 font-medium ${column.align === "right" ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-0.5 rounded-sm font-medium text-inherit hover:text-[color:var(--ds-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
      >
        {column.label}
        {active ? (
          <span aria-hidden="true" className="text-[10px]">{sort.direction === "asc" ? "↑" : "↓"}</span>
        ) : null}
      </button>
    </th>
  );
}

function PaginationControls({ pagination, formatInt, selectLabel }) {
  if (!pagination.rowCount) return null;

  const isFirstPage = pagination.currentPage === 0;
  const isLastPage = pagination.currentPage >= pagination.totalPages - 1;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
      <span className="tabular-nums">
        {`${formatInt(pagination.start)}-${formatInt(pagination.end)} / ${formatInt(pagination.rowCount)}`}
      </span>
      {pagination.totalPages > 1 ? (
        <>
          <button
            type="button"
            disabled={isFirstPage}
            onClick={() => pagination.setPage(pagination.currentPage - 1)}
            className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Trước
          </button>
          <button
            type="button"
            disabled={isLastPage}
            onClick={() => pagination.setPage(pagination.currentPage + 1)}
            className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Sau
          </button>
          <span className="tabular-nums">
            Trang {formatInt(pagination.currentPage + 1)} / {formatInt(pagination.totalPages)}
          </span>
        </>
      ) : null}
      <span className="ml-auto inline-flex items-center gap-1.5">
        <span>Hiển thị</span>
        <select
          aria-label={selectLabel}
          value={pagination.pageSizeMode === "custom" ? "custom" : String(pagination.pageSize)}
          onChange={pagination.handlePageSizeChange}
          className="rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
        >
          {DETAIL_PAGE_SIZE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value="custom">Tuỳ chỉnh...</option>
        </select>
        {pagination.pageSizeMode === "custom" ? (
          <input
            type="number"
            min="1"
            max={MAX_TABLE_PAGE_SIZE}
            aria-label="Nhập số dòng tuỳ chỉnh"
            value={pagination.customInput}
            onChange={pagination.handleCustomInputChange}
            className="w-16 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
          />
        ) : null}
        <span>dòng/trang</span>
      </span>
    </div>
  );
}

function StaffTable({
  totals,
  pagination,
  sort,
  onSortChange,
  selectedStaffKey = null,
  onSelectStaff,
  formatInt,
  formatDecimal,
}) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)]">
        <table aria-label="Bảng nhân viên" className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-xs text-[color:var(--ds-text-muted)]">
              {STAFF_COLUMNS.map((column) => (
                <SortableHeader key={column.key} column={column} sort={sort} onSortChange={onSortChange} />
              ))}
            </tr>
          </thead>
          <tbody>
            {pagination.chunk.map((row) => {
              const selected = !!row.key && row.key === selectedStaffKey;
              const toggleSelected = (event) => onSelectStaff?.(selected ? null : row.key, event?.currentTarget);
              return (
                <tr
                  key={row.key || row.name}
                  tabIndex={0}
                  aria-current={selected ? "true" : undefined}
                  onClick={toggleSelected}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      toggleSelected(event);
                    }
                  }}
                  title={selected ? "Đóng chi tiết nhân viên" : "Mở chi tiết nhân viên"}
                  className={`cursor-pointer border-b border-[color:var(--ds-border-subtle)] last:border-0 hover:bg-ds-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] ${
                    selected ? "bg-[color:var(--ds-surface-muted)]" : ""
                  }`}
                >
                  <td className="px-3 py-2 font-medium text-[color:var(--ds-text-primary)]">{row.name}</td>
                  <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">{row.team}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatInt(row.decls)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatInt(row.items)}</td>
                  <td
                    className="px-3 py-2 text-right tabular-nums"
                    title={row.countOnly ? "Quản lý: chỉ đếm số tờ" : undefined}
                  >
                    {row.countOnly ? "—" : formatDecimal(row.kpi)}
                  </td>
                  <td
                    className="px-3 py-2 text-right tabular-nums"
                    title={row.countOnly ? "Quản lý: chỉ đếm số tờ" : undefined}
                  >
                    {row.countOnly ? "—" : formatDecimal(row.adjust)}
                  </td>
                  <td
                    className="px-3 py-2 text-right font-medium tabular-nums"
                    title={row.countOnly ? "Quản lý: chỉ đếm số tờ" : undefined}
                  >
                    {row.countOnly ? "—" : formatDecimal(row.total)}
                  </td>
                  <td
                    className="px-3 py-2 text-right tabular-nums"
                    title={row.companyNames.length ? row.companyNames.join(", ") : undefined}
                  >
                    {formatInt(row.companies)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] font-medium text-[color:var(--ds-text-primary)]">
              <td className="px-3 py-2 font-semibold">Tổng</td>
              <td className="px-3 py-2" />
              <td className="px-3 py-2 text-right tabular-nums">{formatInt(totals.decls)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatInt(totals.items)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatDecimal(totals.kpi)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatDecimal(totals.adjust)}</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatDecimal(totals.total)}</td>
              <td className="px-3 py-2" />
            </tr>
          </tfoot>
        </table>
      </div>
      <PaginationControls pagination={pagination} formatInt={formatInt} selectLabel="Số dòng nhân viên mỗi trang" />
    </div>
  );
}

function CompanyTable({ pagination, sort, onSortChange, includeNewColumn, formatInt, formatDecimal }) {
  const columns = includeNewColumn ? COMPANY_COLUMNS : COMPANY_COLUMNS.filter((column) => column.key !== "isNew");
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)]">
        <table aria-label="Bảng doanh nghiệp" className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-xs text-[color:var(--ds-text-muted)]">
              {columns.map((column) => (
                <SortableHeader key={column.key} column={column} sort={sort} onSortChange={onSortChange} />
              ))}
            </tr>
          </thead>
          <tbody>
            {pagination.chunk.map((row) => (
              <tr
                key={row.key}
                className="border-b border-[color:var(--ds-border-subtle)] last:border-0 hover:bg-ds-surface-muted"
              >
                <td className="max-w-[22rem] truncate px-3 py-2 font-medium text-[color:var(--ds-text-primary)]" title={row.cong_ty}>
                  {row.cong_ty}
                </td>
                <td className="px-3 py-2 tabular-nums text-[color:var(--ds-text-secondary)]">{row.mst || "—"}</td>
                <td className="max-w-[18rem] truncate px-3 py-2 text-[color:var(--ds-text-secondary)]" title={row.staff || undefined}>
                  {row.staff || "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatInt(row.decls)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatDecimal(row.kpi)}</td>
                {includeNewColumn ? (
                  <td className="px-3 py-2">
                    {row.isNew === true ? (
                      <span className="inline-flex rounded-full bg-[color:var(--ds-success-soft)] px-2 py-0.5 text-xs font-medium text-[color:var(--ds-success-text)]">
                        Mới
                      </span>
                    ) : (
                      <span className="text-[color:var(--ds-text-muted)]">—</span>
                    )}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PaginationControls pagination={pagination} formatInt={formatInt} selectLabel="Số dòng doanh nghiệp mỗi trang" />
    </div>
  );
}

function EmptyState({ message }) {
  return (
    <p className="border border-dashed border-[color:var(--ds-border-subtle)] px-4 py-8 text-center text-sm text-[color:var(--ds-text-secondary)]">
      {message}
    </p>
  );
}

function effectiveSortForMode(sort, by) {
  const keys = by === "company" ? COMPANY_TABLE_SORT_KEYS : STAFF_TABLE_SORT_KEYS;
  return keys.includes(sort?.key) ? sort : { ...DEFAULT_STAFF_SORT };
}

function normalizePanelKey(value) {
  const key = String(value ?? "").trim();
  return key && key !== "all" ? key : null;
}

function buildTeamOptions(teams, staff) {
  const options = [];
  const seen = new Set();
  const addOption = (value, label) => {
    const key = String(value || "").trim();
    const textLabel = String(label || "").trim();
    if (!key || !textLabel || seen.has(key)) return;
    seen.add(key);
    options.push({ value: key, label: textLabel });
  };

  for (const team of Array.isArray(teams) ? teams : []) {
    addOption(team?.key || normalizeName(team?.name), team?.name);
  }

  for (const item of Array.isArray(staff) ? staff : []) {
    const names = Array.isArray(item?.teamNames) && item.teamNames.length
      ? item.teamNames
      : [item?.teamLabel];
    for (const name of names) {
      addOption(normalizeName(name), name);
    }
  }

  return options;
}

export function ReportStaffView({
  reportLoading,
  reportError,
  staff = [],
  staffByKey = null,
  teams = [],
  companyInsights = null,
  query = "",
  team = "all",
  by = "staff",
  sort = DEFAULT_STAFF_SORT,
  selectedStaffKey = null,
  onQueryChange,
  onTeamChange,
  onByChange,
  onSortChange,
  onSelectStaff,
  canExport = true,
  exportDisabledReason = "",
  exporting = false,
  onExportStaffDetail,
  onExportStaffAll,
  columnVisibility = {},
  onToggleColumnVisibility,
  detailPageSize,
  detailPageSizeMode,
  detailPageSizeCustomInput,
  onDetailPageSizeChange,
  onDetailPageSizeCustomInputChange,
  formatInt = fallbackFormatInt,
  formatDecimal = fallbackFormatDecimal,
}) {
  const safeStaff = useMemo(() => (Array.isArray(staff) ? staff : []), [staff]);
  const teamOptions = useMemo(() => buildTeamOptions(teams, safeStaff), [teams, safeStaff]);

  const teamFilteredStaff = useMemo(
    () => filterStaffRows(safeStaff, { team }),
    [safeStaff, team],
  );
  const filteredStaff = useMemo(
    () => filterStaffRows(safeStaff, { q: query, team }),
    [safeStaff, query, team],
  );
  const effectiveSort = useMemo(() => effectiveSortForMode(sort, by), [sort, by]);

  const staffRows = useMemo(() => buildStaffRows(filteredStaff), [filteredStaff]);
  const sortedStaffRows = useMemo(() => sortRows(staffRows, effectiveSort), [staffRows, effectiveSort]);
  const staffTotals = useMemo(() => buildStaffTotals(staffRows), [staffRows]);

  const companyRowsAll = useMemo(
    () => buildCompanyRows(teamFilteredStaff, companyInsights),
    [teamFilteredStaff, companyInsights],
  );
  const filteredCompanyRows = useMemo(
    () => filterCompanyRows(companyRowsAll, { q: query }),
    [companyRowsAll, query],
  );
  const sortedCompanyRows = useMemo(
    () => sortRows(filteredCompanyRows, effectiveSort),
    [filteredCompanyRows, effectiveSort],
  );

  const staffPagination = useTablePagination(sortedStaffRows, `staff|${query}|${team}`);
  const companyPagination = useTablePagination(sortedCompanyRows, `company|${query}|${team}`);

  const panelStaffKey = normalizePanelKey(selectedStaffKey);
  const searchInputRef = useRef(null);
  const detailOpenerRowRef = useRef(null);
  const detailDialogWasOpenRef = useRef(false);

  const selectStaffForPanel = useCallback(
    (nextKey, sourceElement) => {
      if (sourceElement) {
        detailOpenerRowRef.current = sourceElement;
      }
      onSelectStaff?.(normalizePanelKey(nextKey) || "all");
    },
    [onSelectStaff],
  );

  const handleDetailDialogOpenChange = useCallback(
    (open) => {
      if (!open) {
        selectStaffForPanel(null);
      }
    },
    [selectStaffForPanel],
  );

  const panelStaff = useMemo(() => {
    if (!panelStaffKey || by !== "staff") return null;
    const keyMatches = (item) => String(item?.key ?? "") === panelStaffKey;
    if (!filteredStaff.some(keyMatches)) return null;
    const fromLookup = typeof staffByKey?.get === "function" ? staffByKey.get(panelStaffKey) : null;
    return fromLookup || filteredStaff.find(keyMatches) || null;
  }, [panelStaffKey, by, filteredStaff, staffByKey]);

  // Filter/search/team/mode làm nhân viên biến mất khỏi kết quả thì panel không còn
  // ngữ cảnh nữa và phải đóng. Sort không đổi filteredStaff nên không chạy nhánh này.
  useEffect(() => {
    if (panelStaffKey && !panelStaff) {
      selectStaffForPanel(null);
    }
  }, [panelStaffKey, panelStaff, selectStaffForPanel]);

  // Dialog không có DialogTrigger vì trigger thật là từng dòng <tr>. Radix thực hiện
  // khôi phục focus mặc định trong một macrotask, nên focus lại sau một tick để luôn
  // về đúng dòng đã mở; nếu dòng đã bị lọc mất thì về ô tìm kiếm gần nhất.
  useEffect(() => {
    if (panelStaff) {
      detailDialogWasOpenRef.current = true;
      return undefined;
    }
    if (!detailDialogWasOpenRef.current) return undefined;
    detailDialogWasOpenRef.current = false;

    const timeoutId = window.setTimeout(() => {
      const openerRow = detailOpenerRowRef.current;
      const focusTarget = openerRow?.isConnected ? openerRow : searchInputRef.current;
      focusTarget?.focus();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [panelStaff]);

  if (reportLoading) {
    return <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-text-secondary)]">Đang tải dữ liệu báo cáo…</p>;
  }
  if (reportError) {
    return <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-destructive)]">{reportError}</p>;
  }

  const hasStaffData = safeStaff.length > 0;
  const includeNewColumn = !!companyInsights && Array.isArray(companyInsights.companies);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[color:var(--ds-text-muted)]" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange?.(event.target.value)}
            placeholder="Tìm nhân viên, MST, công ty..."
            aria-label="Tìm nhân viên, MST hoặc công ty"
            className="w-72 max-w-full rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] py-1.5 pl-8 pr-2 text-sm text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
          />
        </div>

        <select
          aria-label="Lọc theo tổ đội"
          value={team}
          onChange={(event) => onTeamChange?.(event.target.value)}
          className="min-w-40 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1.5 text-sm text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
        >
          <option value="all">Tất cả tổ đội</option>
          {teamOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 rounded-full bg-[color:var(--ds-surface-muted)] px-1 py-1" role="group" aria-label="Chế độ xem theo nhân viên hoặc doanh nghiệp">
          <button
            type="button"
            aria-pressed={by === "staff"}
            onClick={() => onByChange?.("staff")}
            className={getSegmentedButtonClass(by === "staff")}
          >
            Theo nhân viên
          </button>
          <button
            type="button"
            aria-pressed={by === "company"}
            onClick={() => onByChange?.("company")}
            className={getSegmentedButtonClass(by === "company")}
          >
            Theo doanh nghiệp
          </button>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => onExportStaffAll?.()}
            disabled={!canExport || exporting}
            className="inline-flex items-center rounded-full border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ds-text-inverse)] transition-colors hover:bg-[color:var(--ds-accent-strong)] disabled:cursor-not-allowed disabled:border-[color:var(--ds-border-subtle)] disabled:bg-[color:var(--ds-surface-muted)] disabled:text-[color:var(--ds-text-disabled)]"
          >
            {exporting ? "Đang xuất..." : "Xuất Excel"}
          </button>
        </div>
      </div>

      {by === "staff" ? (
        sortedStaffRows.length ? (
          <StaffTable
            totals={staffTotals}
            pagination={staffPagination}
            sort={effectiveSort}
            onSortChange={onSortChange}
            selectedStaffKey={panelStaffKey}
            onSelectStaff={selectStaffForPanel}
            formatInt={formatInt}
            formatDecimal={formatDecimal}
          />
        ) : (
          <EmptyState
            message={hasStaffData
              ? "Không có nhân viên nào khớp với bộ lọc hiện tại."
              : "Chưa có dữ liệu nhân viên trong giai đoạn được chọn."}
          />
        )
      ) : sortedCompanyRows.length ? (
        <CompanyTable
          pagination={companyPagination}
          sort={effectiveSort}
          onSortChange={onSortChange}
          includeNewColumn={includeNewColumn}
          formatInt={formatInt}
          formatDecimal={formatDecimal}
        />
      ) : (
        <EmptyState
          message={hasStaffData
            ? "Không có doanh nghiệp nào khớp với bộ lọc hiện tại."
            : "Chưa có dữ liệu nhân viên trong giai đoạn được chọn."}
        />
      )}

      <AppDialog open={!!panelStaff} onOpenChange={handleDetailDialogOpenChange}>
        <AppDialogContent
          size="xl"
          className="flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden p-0 sm:max-h-[85vh]"
        >
          {panelStaff ? (
            <ReportStaffDetailPanel
              staff={panelStaff}
              canExport={canExport}
              exportDisabledReason={exportDisabledReason}
              onExport={() => onExportStaffDetail?.(panelStaff)}
              exporting={exporting}
              columnVisibility={columnVisibility}
              onToggleColumnVisibility={onToggleColumnVisibility}
              detailPageSize={detailPageSize}
              detailPageSizeMode={detailPageSizeMode}
              detailPageSizeCustomInput={detailPageSizeCustomInput}
              onDetailPageSizeChange={onDetailPageSizeChange}
              onDetailPageSizeCustomInputChange={onDetailPageSizeCustomInputChange}
            />
          ) : null}
        </AppDialogContent>
      </AppDialog>
    </div>
  );
}

export default ReportStaffView;
