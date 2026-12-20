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
} from "@/components/reporting/reportingDetailUtils.js";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import { sortRows } from "@/components/reporting/sortRows.js";
import {
  DEFAULT_STAFF_SORT,
  STAFF_TABLE_SORT_KEYS,
  attachRanks,
  attachTeamAverage,
  buildStaffRows,
  buildStaffTotals,
  filterStaffByState,
  filterStaffRows,
} from "@/components/reporting/staffViewModel.js";
import { CountDelta } from "@/components/reporting/shared/CountDelta.jsx";
import { RankMove } from "@/components/reporting/shared/RankMove.jsx";
import { buildDeclsDeltas } from "@/components/reporting/overview/rankModel.js";
import { StaffDetailDialog } from "@/components/reporting/StaffDetailDialog.jsx";
import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";
import { useReportDetailRows } from "@/components/reporting/useReportDetailRows.js";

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


function clampPageSize(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return Math.max(1, Math.min(MAX_TABLE_PAGE_SIZE, Math.round(numeric)));
}

// Phân trang cục bộ cho một bảng. Mặc định 50 dòng theo spec; control preset/custom
// bám pattern của StaffDetailDialog/TeamDetail nhưng state không lưu preference.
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

function formatVsTeam(value) {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0%";
  const abs = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(Math.abs(value));
  return `${value > 0 ? "+" : "−"}${abs}%`;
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
              <th className="px-3 py-2 text-left font-medium">Hạng</th>
              {STAFF_COLUMNS.map((column) => (
                <SortableHeader key={column.key} column={column} sort={sort} onSortChange={onSortChange} />
              ))}
              <th className="px-3 py-2 text-right font-medium">So với trung bình tổ</th>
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
                  <td className="px-3 py-2">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      {row.rank ?? "—"}
                      <RankMove move={row.move} />
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium text-[color:var(--ds-text-primary)]">{row.name}</td>
                  <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">{row.team}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    <span className="inline-flex items-center justify-end gap-1">
                      <CountDelta delta={row.declsDelta} />
                      {formatInt(row.decls)}
                    </span>
                  </td>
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
                  <td
                    className={`px-3 py-2 text-right tabular-nums ${
                      Number.isFinite(row.vsTeam) && row.vsTeam > 0
                        ? "text-[color:var(--ds-success-text)]"
                        : Number.isFinite(row.vsTeam) && row.vsTeam < 0
                          ? "text-[color:var(--ds-destructive)]"
                          : ""
                    }`}
                  >
                    {formatVsTeam(row.vsTeam)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] font-medium text-[color:var(--ds-text-primary)]">
              <td className="px-3 py-2" />
              <td className="px-3 py-2 font-semibold">Tổng</td>
              <td className="px-3 py-2" />
              <td className="px-3 py-2 text-right tabular-nums">{formatInt(totals.decls)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatInt(totals.items)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatDecimal(totals.kpi)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{formatDecimal(totals.adjust)}</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatDecimal(totals.total)}</td>
              <td className="px-3 py-2" />
              <td className="px-3 py-2" />
            </tr>
          </tfoot>
        </table>
      </div>
      <PaginationControls pagination={pagination} formatInt={formatInt} selectLabel="Số dòng nhân viên mỗi trang" />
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

function effectiveStaffSort(sort) {
  return STAFF_TABLE_SORT_KEYS.includes(sort?.key) ? sort : { ...DEFAULT_STAFF_SORT };
}

function normalizePanelKey(value) {
  const key = String(value ?? "").trim();
  return key && key !== "all" ? key : null;
}

function buildTeamOptions(teams, staff) {
  const options = [];
  const seen = new Set();
  const seenLabels = new Set();
  const addOption = (value, label) => {
    const key = String(value || "").trim();
    const textLabel = String(label || "").trim();
    // Khử trùng cả theo nhãn đã chuẩn hóa: bucket "__unassigned_team__" của read model
    // và teamLabel "Chưa gán tổ đội" của nhân viên chưa gán là một nhóm, không được hiện hai lần.
    const labelKey = normalizeName(textLabel);
    if (!key || !textLabel || seen.has(key) || seenLabels.has(labelKey)) return;
    seen.add(key);
    seenLabels.add(labelKey);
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
  offices = null,
  query = "",
  team = "all",
  show = "all",
  sort = DEFAULT_STAFF_SORT,
  selectedStaffKey = null,
  onQueryChange,
  onTeamChange,
  onShowChange,
  onSortChange,
  onSelectStaff,
  onNavigateStaff,
  rankMoves = null,
  previousStaff = null,
  from,
  to,
  ruleId,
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
  const effectiveSort = useMemo(() => effectiveStaffSort(sort), [sort]);

  // Hang va muc so voi trung binh to la thong ke cua population (chi loc theo to),
  // khong phu thuoc q/show; q va show chi an/hien cac dong sau khi da gan chi so.
  const populationRows = useMemo(() => {
    const base = buildStaffRows(teamFilteredStaff);
    const deltas = buildDeclsDeltas(teamFilteredStaff, previousStaff);
    return attachTeamAverage(attachRanks(base, rankMoves)).map((row) => {
      const delta = deltas.get(row.key);
      return { ...row, declsDelta: Number.isFinite(delta) ? delta : null };
    });
  }, [teamFilteredStaff, rankMoves, previousStaff]);
  const displayRows = useMemo(() => {
    const visibleKeys = new Set(
      filteredStaff.map((item) => item?.key || item?.name),
    );
    const afterQuery = populationRows.filter((row) => visibleKeys.has(row.key || row.name));
    return filterStaffByState(afterQuery, show);
  }, [populationRows, filteredStaff, show]);
  const sortedStaffRows = useMemo(() => sortRows(displayRows, effectiveSort), [displayRows, effectiveSort]);
  const staffTotals = useMemo(() => buildStaffTotals(displayRows), [displayRows]);

  const staffPagination = useTablePagination(sortedStaffRows, `staff|${query}|${team}|${show}`);

  // Tải lười dòng tờ khai chi tiết cho dialog (design mục 13). Sau E1 payload nền
  // không kèm rows (rowsLoaded=false) — nếu không nối hook này thì tab Tờ khai/Phiếu điểm
  // trong dialog luôn đếm 0 (hồi quy Lan báo 2026-12-09). version = staff identity để
  // cache xóa khi dữ liệu báo cáo mới về.
  const detailRowsApi = useReportDetailRows({ from, to, ruleId, version: staff });

  const panelStaffKey = normalizePanelKey(selectedStaffKey);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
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
    if (!panelStaffKey) return null;
    const keyMatches = (item) => String(item?.key ?? "") === panelStaffKey;
    if (!filteredStaff.some(keyMatches)) return null;
    const fromLookup = typeof staffByKey?.get === "function" ? staffByKey.get(panelStaffKey) : null;
    return fromLookup || filteredStaff.find(keyMatches) || null;
  }, [panelStaffKey, filteredStaff, staffByKey]);

  // rows của người đang mở: lấy từ cache tải lười khi payload nền không kèm;
  // đang tải/lỗi thì giữ nguyên rows sẵn có, tab cập nhật ngay khi fetch xong.
  const dialogDetailRows = useMemo(() => {
    if (!panelStaff) return null;
    return detailRowsApi.getRows("staff", {
      ...panelStaff,
      // Trước E1 rows luôn đi kèm view model: coi như đã tải để hook không fetch thật.
      rowsLoaded: panelStaff.rowsLoaded ?? Array.isArray(panelStaff.rows),
    });
  }, [detailRowsApi, panelStaff]);

  const dialogStaff = useMemo(() => {
    if (!panelStaff) return null;
    return dialogDetailRows?.status === "ready" && Array.isArray(dialogDetailRows.rows)
      ? { ...panelStaff, rows: dialogDetailRows.rows }
      : panelStaff;
  }, [dialogDetailRows, panelStaff]);

  // Filter/search/team/mode làm nhân viên biến mất khỏi kết quả thì panel không còn
  // ngữ cảnh nữa và phải đóng. Sort không đổi filteredStaff nên không chạy nhánh này.
  // Danh sách còn rỗng = báo cáo chưa tải xong (mở link có staff=): giữ người đã chọn,
  // dữ liệu về thì dialog tự bật (cng-z8u4).
  const staffLoaded = Array.isArray(staff) && staff.length > 0;
  useEffect(() => {
    if (panelStaffKey && !panelStaff && staffLoaded) {
      selectStaffForPanel(null);
    }
  }, [panelStaffKey, panelStaff, staffLoaded, selectStaffForPanel]);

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

  const panelRow = useMemo(
    () => populationRows.find((row) => row.key === panelStaffKey) || null,
    [populationRows, panelStaffKey],
  );
  const rankedTotal = useMemo(
    () => populationRows.filter((row) => row.rank !== null).length,
    [populationRows],
  );

  // Nguoi truoc/sau di theo danh sach bang dang hien thi (sau loc + sort, khong phan trang),
  // quay vong o hai dau; an khi chi con mot dong (design muc 9).
  const navigation = useMemo(() => {
    if (!panelStaffKey || sortedStaffRows.length < 2) return null;
    const index = sortedStaffRows.findIndex((row) => row.key === panelStaffKey);
    if (index < 0) return null;
    const len = sortedStaffRows.length;
    const go = (delta) => {
      const target = sortedStaffRows[(index + delta + len) % len];
      if (!target?.key) return;
      if (onNavigateStaff) onNavigateStaff(target.key);
      else selectStaffForPanel(target.key);
    };
    return { onPrev: () => go(-1), onNext: () => go(1) };
  }, [panelStaffKey, sortedStaffRows, onNavigateStaff, selectStaffForPanel]);

  const comparison = useMemo(() => {
    if (!panelRow || panelRow.countOnly || !Number.isFinite(panelRow.vsTeam)) return null;
    const teamOf = (row) =>
      Array.isArray(row?.teamNames) && row.teamNames.length ? row.teamNames[0] : row?.team;
    const teamName = teamOf(panelRow);
    const teamRows = populationRows.filter((row) => row.rank !== null && teamOf(row) === teamName);
    if (teamRows.length < 2) return null;
    const meanOf = (fn) => teamRows.reduce((sum, row) => sum + fn(row), 0) / teamRows.length;
    const perDecl = (row) => (row.decls ? row.kpi / row.decls : 0);
    return {
      teamName,
      person: { decls: panelRow.decls, kpi: panelRow.kpi, perDecl: perDecl(panelRow) },
      mean: { decls: meanOf((row) => row.decls), kpi: meanOf((row) => row.kpi), perDecl: meanOf(perDecl) },
    };
  }, [panelRow, populationRows]);

  const pickSuggestion = useCallback(
    (row) => {
      if (!row?.key) return;
      setSuggestionsOpen(false);
      onQueryChange?.("");
      selectStaffForPanel(row.key);
    },
    [onQueryChange, selectStaffForPanel],
  );

  if (reportLoading) {
    return <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-text-secondary)]">Đang tải dữ liệu báo cáo…</p>;
  }
  if (reportError) {
    return <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-destructive)]">{reportError}</p>;
  }

  const hasStaffData = safeStaff.length > 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-full">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[color:var(--ds-text-muted)]" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange?.(event.target.value)}
            onFocus={() => setSuggestionsOpen(true)}
            onBlur={() => setSuggestionsOpen(false)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setSuggestionsOpen(false);
              } else if (event.key === "Enter" && suggestionsOpen && query.trim() && sortedStaffRows.length) {
                event.preventDefault();
                pickSuggestion(sortedStaffRows[0]);
              }
            }}
            placeholder="Gõ hoặc chọn tên nhân viên…"
            aria-label="Lọc nhanh nhân viên"
            className="w-72 max-w-full rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] py-1.5 pl-8 pr-2 text-sm text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
          />
          {suggestionsOpen && query.trim() && sortedStaffRows.length ? (
            <div
              role="listbox"
              aria-label="Gợi ý nhân viên"
              className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] shadow-md"
            >
              {sortedStaffRows.slice(0, 8).map((row) => (
                <button
                  key={row.key || row.name}
                  type="button"
                  role="option"
                  aria-selected="false"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pickSuggestion(row);
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)]"
                >
                  <span>{row.name}</span>
                  <span className="text-xs text-[color:var(--ds-text-muted)]">{row.team}</span>
                </button>
              ))}
            </div>
          ) : null}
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

        <SegmentedControl
          label="Lọc nhanh theo trạng thái"
          value={show}
          onChange={(next) => onShowChange?.(next)}
          options={[
            { value: "all", label: "Tất cả" },
            { value: "above", label: "Trên trung bình tổ" },
            { value: "below", label: "Dưới trung bình tổ" },
            { value: "idle", label: "Chưa có tờ khai" },
          ]}
        />

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => onExportStaffAll?.()}
            disabled={!canExport || exporting}
            className="inline-flex items-center rounded-full border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ds-text-inverse)] transition-colors hover:bg-[color:var(--ds-accent-strong)] disabled:cursor-not-allowed disabled:border-[color:var(--ds-border-subtle)] disabled:bg-[color:var(--ds-surface-muted)] disabled:text-[color:var(--ds-text-muted-soft)]"
          >
            {exporting ? "Đang xuất..." : "Xuất Excel"}
          </button>
        </div>
      </div>

      {sortedStaffRows.length ? (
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
      )}

      <AppDialog open={!!panelStaff} onOpenChange={handleDetailDialogOpenChange}>
        <AppDialogContent
          size="xl"
          aria-label={panelStaff ? `Chi tiết nhân viên: ${panelStaff.name}` : "Chi tiết nhân viên"}
          className="flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden p-0 sm:max-h-[85vh]"
        >
          {panelStaff ? (
            <StaffDetailDialog
              staff={dialogStaff}
              detailRows={dialogDetailRows}
              onRetryRows={() => detailRowsApi.retry("staff", panelStaff?.key || panelStaff?.name || "")}
              offices={offices}
              rank={panelRow?.rank ?? null}
              move={panelRow?.move ?? null}
              rankedTotal={rankedTotal}
              comparison={comparison}
              navigation={navigation}
              declarationsHref={declarationsHref({ from, to, staff: panelStaff.name })}
              from={from}
              to={to}
              visibleColumns={columnVisibility}
              onToggleColumnVisibility={onToggleColumnVisibility}
              detailPageSize={detailPageSize}
              detailPageSizeMode={detailPageSizeMode}
              detailPageSizeCustomInput={detailPageSizeCustomInput}
              onDetailPageSizeChange={onDetailPageSizeChange}
              onDetailPageSizeCustomInputChange={onDetailPageSizeCustomInputChange}
              canExport={canExport}
              exportDisabledReason={exportDisabledReason}
              exporting={exporting}
              onExport={() => onExportStaffDetail?.(dialogStaff)}
              onClose={() => selectStaffForPanel(null)}
              formatInt={formatInt}
              formatDecimal={formatDecimal}
            />
          ) : null}
        </AppDialogContent>
      </AppDialog>
    </div>
  );
}

export default ReportStaffView;
