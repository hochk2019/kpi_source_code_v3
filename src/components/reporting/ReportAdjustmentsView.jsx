import React, { useEffect, useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";

import {
  ADJUSTMENT_STATUS_OPTIONS,
  DEFAULT_ADJUSTMENTS_SORT,
  buildAdjustmentRows,
  filterAdjustmentRows,
} from "@/components/reporting/adjustmentsViewModel.js";
import { sortRows } from "@/components/reporting/sortRows.js";
import { adjustmentsHref } from "@/components/reporting/shared/reportLinks.js";
import {
  formatDecimal as fallbackFormatDecimal,
  formatInt as fallbackFormatInt,
} from "@/components/reporting/reportingDetailUtils.js";
import { AdjustmentKeyNumbers } from "@/components/reporting/adjustments/AdjustmentKeyNumbers.jsx";
import { GroupBalancePanel } from "@/components/reporting/adjustments/GroupBalancePanel.jsx";
import { RankShiftPanel } from "@/components/reporting/adjustments/RankShiftPanel.jsx";
import { ErrorRatePanel } from "@/components/reporting/adjustments/ErrorRatePanel.jsx";
import { FaultCompaniesPanel } from "@/components/reporting/adjustments/FaultCompaniesPanel.jsx";
import { StaffGroupMatrix } from "@/components/reporting/adjustments/StaffGroupMatrix.jsx";
import {
  buildAdjustmentKeyNumbers,
  buildErrorRates,
  buildFaultCompanies,
  buildGroupBalance,
  buildRankShifts,
  buildStaffGroupMatrix,
  filterAdjustmentsInRange,
} from "@/components/reporting/adjustments/adjustmentsStats.js";

const STATUS_META = {
  pending: {
    label: "Chờ duyệt",
    className: "bg-[color:var(--ds-warning-soft)] text-[color:var(--ds-warning-text)]",
  },
  approved: {
    label: "Đã duyệt",
    className: "bg-[color:var(--ds-success-soft)] text-[color:var(--ds-success-text)]",
  },
  rejected: {
    label: "Đã từ chối",
    className: "bg-[color:var(--ds-destructive-soft)] text-[color:var(--ds-destructive)]",
  },
};

const TABLE_PAGE_SIZE = 50;

const ADJUSTMENT_COLUMNS = [
  { key: "dateRaw", label: "Ngày", align: "left", type: "number" },
  { key: "staffName", label: "Nhân viên", align: "left", type: "text" },
  { key: "teamName", label: "Tổ đội", align: "left", type: "text" },
  { key: "reason", label: "Lý do", align: "left", type: "text" },
  { key: "points", label: "Điểm", align: "right", type: "number" },
  { key: "status", label: "Trạng thái", align: "left", type: "text" },
  { key: "approver", label: "Người duyệt", align: "left", type: "text" },
];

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

function formatSignedPoints(value, formatDecimal) {
  const points = Number(value);
  if (!Number.isFinite(points) || points === 0) return formatDecimal(0);
  if (points > 0) return `+${formatDecimal(points)}`;
  return `−${formatDecimal(Math.abs(points))}`;
}

function buildTeamOptions(rows) {
  return Array.from(new Set(rows.map((row) => row.teamName).filter(Boolean)))
    .sort((left, right) => left.localeCompare(right, "vi"));
}

export function ReportAdjustmentsView({
  adjustmentsReport,
  query = "",
  status = "all",
  team = "all",
  sort = DEFAULT_ADJUSTMENTS_SORT,
  onQueryChange,
  onStatusChange,
  onTeamChange,
  onSortChange,
  onNavigate,
  reportRange = null,
  formatInt = fallbackFormatInt,
  formatDecimal = fallbackFormatDecimal,
  staffList = [],
  teamList = [],
  summaryKpi = 0,
  previousAdjustments = null,
  errBy = "staff",
  onErrByChange,
  onSelectStaff,
}) {
  const rows = useMemo(
    () => buildAdjustmentRows(adjustmentsReport?.list),
    [adjustmentsReport],
  );
  // Thống kê theo spec report-adjustments-stats: chỉ phiếu trong kỳ (lọc theo tháng của phiếu),
  // chỉ phiếu đã duyệt đi vào số liệu; mọi hàm tính nằm trong adjustmentsStats.js.
  const rangeList = useMemo(
    () => filterAdjustmentsInRange(adjustmentsReport?.list, reportRange),
    [adjustmentsReport, reportRange],
  );
  const keyNumbers = useMemo(
    () => buildAdjustmentKeyNumbers({ list: rangeList, summaryKpi, previous: previousAdjustments }),
    [rangeList, summaryKpi, previousAdjustments],
  );
  const groupBalance = useMemo(() => buildGroupBalance(rangeList), [rangeList]);
  const staffErrorRates = useMemo(() => buildErrorRates({ list: rangeList, rows: staffList, by: "staff" }), [rangeList, staffList]);
  const teamErrorRates = useMemo(() => buildErrorRates({ list: rangeList, rows: teamList, by: "team" }), [rangeList, teamList]);
  const staffMatrix = useMemo(() => buildStaffGroupMatrix(rangeList), [rangeList]);
  const rankShifts = useMemo(() => buildRankShifts(staffList), [staffList]);
  const faultCompanies = useMemo(() => buildFaultCompanies(rangeList), [rangeList]);
  const pendingHref = useMemo(
    () => adjustmentsHref({ from: reportRange?.from, to: reportRange?.to, status: "pending" }),
    [reportRange],
  );
  const filteredRows = useMemo(
    () => filterAdjustmentRows(rows, { query, status, team }),
    [rows, query, status, team],
  );
  const sortedRows = useMemo(() => sortRows(filteredRows, sort), [filteredRows, sort]);
  const teamOptions = useMemo(() => buildTeamOptions(rows), [rows]);

  const [page, setPage] = useState(0);
  const rowCount = sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(rowCount / TABLE_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const start = rowCount === 0 ? 0 : currentPage * TABLE_PAGE_SIZE + 1;
  const pageRows = sortedRows.slice(currentPage * TABLE_PAGE_SIZE, currentPage * TABLE_PAGE_SIZE + TABLE_PAGE_SIZE);
  const end = rowCount === 0 ? 0 : start + pageRows.length - 1;
  const resetKey = `${query}|${status}|${team}|${sort?.key || ""}|${sort?.direction || ""}`;

  useEffect(() => {
    setPage(0);
  }, [resetKey]);

  useEffect(() => {
    if (page > totalPages - 1) {
      setPage(totalPages - 1);
    }
  }, [page, totalPages]);

  return (
    <div className="space-y-3">
      <AdjustmentKeyNumbers numbers={keyNumbers} pendingHref={pendingHref} formatDecimal={formatDecimal} formatInt={formatInt} />

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <GroupBalancePanel groups={groupBalance} formatDecimal={formatDecimal} />
        <RankShiftPanel shifts={rankShifts} onSelectStaff={onSelectStaff} />
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ErrorRatePanel
          staffRates={staffErrorRates}
          teamRates={teamErrorRates}
          by={errBy}
          onByChange={onErrByChange}
          onSelectStaff={onSelectStaff}
        />
        <FaultCompaniesPanel companies={faultCompanies} from={reportRange?.from} to={reportRange?.to} />
      </div>

      <StaffGroupMatrix matrix={staffMatrix} formatDecimal={formatDecimal} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[color:var(--ds-text-muted)]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => onQueryChange?.(event.target.value)}
            placeholder="Tìm nhân viên, lý do, công ty…"
            aria-label="Tìm nhân viên, lý do hoặc công ty"
            className="w-72 max-w-full rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] py-1.5 pl-8 pr-2 text-sm text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
          />
        </div>

        <select
          aria-label="Lọc theo trạng thái"
          value={status}
          onChange={(event) => onStatusChange?.(event.target.value)}
          className="min-w-40 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1.5 text-sm text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
        >
          {ADJUSTMENT_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Lọc theo tổ đội"
          value={team}
          onChange={(event) => onTeamChange?.(event.target.value)}
          className="min-w-36 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1.5 text-sm text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
        >
          <option value="all">Tất cả tổ đội</option>
          {teamOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>

        {typeof onNavigate === "function" ? (
          <a
            href={adjustmentsHref({ from: reportRange?.from, to: reportRange?.to })}
            className="ml-auto inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-sm font-medium text-[color:var(--ds-accent)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
          >
            <ExternalLink size={14} aria-hidden="true" />
            Mở trang Điểm cộng trừ
          </a>
        ) : null}
      </div>

      <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
        <table aria-label="Bảng điểm cộng trừ" className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-xs text-[color:var(--ds-text-muted)]">
              {ADJUSTMENT_COLUMNS.map((column) => (
                <SortableHeader key={column.key} column={column} sort={sort} onSortChange={onSortChange} />
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={ADJUSTMENT_COLUMNS.length} className="px-3 py-8 text-left text-sm text-[color:var(--ds-text-muted)] sm:text-center">
                  Không có điểm cộng trừ nào
                </td>
              </tr>
            ) : pageRows.map((row) => {
              const statusMeta = STATUS_META[row.status] || STATUS_META.pending;
              const pointTone = row.points > 0
                ? "text-[color:var(--ds-success-text)]"
                : row.points < 0
                  ? "text-[color:var(--ds-destructive)]"
                  : "text-[color:var(--ds-text-primary)]";

              return (
                <tr key={row.id} className="border-b border-[color:var(--ds-border-subtle)] transition-colors duration-(--ds-duration-fast) last:border-0 hover:bg-ds-surface-muted">
                  <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">{row.date || "—"}</td>
                  <td className="px-3 py-2 font-medium text-[color:var(--ds-text-primary)]">{row.staffName || "—"}</td>
                  <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">{row.teamName || "—"}</td>
                  <td className="max-w-[24rem] truncate px-3 py-2 text-[color:var(--ds-text-secondary)]" title={row.reason || undefined}>
                    {row.reason || "—"}
                  </td>
                  <td className={`px-3 py-2 text-right font-medium tabular-nums ${pointTone}`}>
                    {formatSignedPoints(row.points, formatDecimal)}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusMeta.className}`}>
                      {statusMeta.label}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-[color:var(--ds-text-secondary)]">{row.approver || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
          <span className="tabular-nums">
            {`${formatInt(start)}-${formatInt(end)} / ${formatInt(rowCount)}`}
          </span>
          <button
            type="button"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
            className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Trước
          </button>
          <button
            type="button"
            disabled={currentPage >= totalPages - 1}
            onClick={() => setPage(currentPage + 1)}
            className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Sau
          </button>
          <span className="tabular-nums">
            Trang {formatInt(currentPage + 1)} / {formatInt(totalPages)}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export default ReportAdjustmentsView;
