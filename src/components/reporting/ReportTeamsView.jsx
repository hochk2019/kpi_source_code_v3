import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Search } from "lucide-react";

import { normalizeName } from "@/lib/store.js";

import { CompanySummaryTable } from "@/components/reporting/CompanySummaryTable.jsx";
import { TeamKpiPanel } from "@/components/reporting/overview/TeamKpiPanel.jsx";
import { formatChange } from "@/components/reporting/overview/overviewMath.js";
import {
  DEFAULT_DETAIL_PAGE_SIZE,
  formatDecimal as fallbackFormatDecimal,
  formatInt as fallbackFormatInt,
} from "@/components/reporting/reportingDetailUtils.js";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import { sortRows } from "@/components/reporting/sortRows.js";
import { TeamDetail } from "@/components/reporting/TeamDetail.jsx";
import { TeamSwitcher } from "@/components/reporting/TeamSwitcher.jsx";
import { buildTeamRows } from "@/components/reporting/teamsViewModel.js";
import { useReportDetailRows } from "@/components/reporting/useReportDetailRows.js";

const SORTABLE_COLUMNS = [
  { key: "name", label: "Tổ đội", align: "left" },
  { key: "members", label: "Nhân viên", align: "right" },
  { key: "decls", label: "Tờ khai", align: "right" },
  { key: "kpi", label: "Điểm KPI", align: "right" },
  { key: "adjust", label: "Điểm cộng trừ", align: "right" },
  { key: "total", label: "Tổng điểm", align: "right" },
  { key: "share", label: "Tỷ trọng", align: "left" },
  { key: "change", label: "So với kỳ trước", align: "right" },
];

const CHANGE_TONE = {
  up: "text-[color:var(--ds-success-text)]",
  down: "text-[color:var(--ds-destructive)]",
};

function signedDecimal(formatDecimal, value) {
  if (!Number.isFinite(value) || value === 0) return formatDecimal(0);
  return `${value > 0 ? "+" : "−"}${formatDecimal(Math.abs(value))}`;
}

function ChangeCell({ change }) {
  if (!Number.isFinite(change)) {
    return <span className="text-[color:var(--ds-text-muted)]">—</span>;
  }
  if (change === 0) {
    return <span className="text-[color:var(--ds-text-secondary)]">0%</span>;
  }
  return (
    <span className={`font-medium tabular-nums ${CHANGE_TONE[change > 0 ? "up" : "down"]}`}>
      {formatChange(change)}
    </span>
  );
}

function ShareCell({ share }) {
  const width = Math.max(0, Math.min(100, share));
  const label = `${new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(width)}%`;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 shrink-0 rounded-full bg-[color:var(--ds-surface-muted)]" aria-hidden="true">
        <div
          className="h-1.5 rounded-full bg-[color:var(--ds-chart-1,var(--ds-accent))]"
          style={{ width: `${width}%` }}
        />
      </div>
      <span className="tabular-nums text-[color:var(--ds-text-secondary)]">{label}</span>
    </div>
  );
}

// View "Theo tổ đội" (spec report-page-upgrade design mục 8): bảng các tổ luôn gọn ở trên,
// dòng được chọn tô nổi (aria-selected, nền --ds-accent-soft, thanh 3px bên trái); chi tiết
// hiện BÊN DƯỚI bảng (không mở rộng trong hàng), kèm thanh "Chi tiết tổ" dính đầu màn hình
// để đổi tổ mà không phải cuộn lên.
export function ReportTeamsView({
  teamLeads,
  reportLoading,
  reportError,
  teams,
  previousTeams = [],
  companyGroups = [],
  from,
  to,
  ruleId,
  sort,
  onSortChange,
  displayMode = "table",
  onDisplayModeChange,
  expandedTeamKey,
  onExpandTeam,
  onSelectMember,
  canExport,
  exporting,
  onExportAll,
  onExportDetail,
  columnVisibility = {},
  onToggleColumnVisibility,
  detailPageSize = DEFAULT_DETAIL_PAGE_SIZE,
  detailPageSizeMode = "preset",
  detailPageSizeCustomInput = "",
  onDetailPageSizeChange,
  onDetailPageSizeCustomInputChange,
  formatInt = fallbackFormatInt,
  formatDecimal = fallbackFormatDecimal,
}) {
  const [search, setSearch] = useState("");
  const [chartViewMode, setChartViewMode] = useState("rank");
  const [companiesOpen, setCompaniesOpen] = useState(false);
  const switcherRef = useRef(null);
  const scrollPendingRef = useRef(false);

  // So với kỳ trước lấy từ report.previous.teams (design mục 8) — không còn request riêng.
  const previousTeamsKpi = useMemo(() => {
    const map = new Map();
    for (const entry of Array.isArray(previousTeams) ? previousTeams : []) {
      if (entry?.key) map.set(entry.key, Number(entry.kpi) || 0);
    }
    return map;
  }, [previousTeams]);

  const rows = useMemo(() => {
    const built = buildTeamRows(teams, previousTeamsKpi);
    const needle = normalizeName(search.trim());
    const filtered = needle
      ? built.filter((row) => normalizeName(row.name).includes(needle))
      : built;
    return sortRows(filtered, sort);
  }, [teams, previousTeamsKpi, search, sort]);

  // Thứ tự tổ trên thanh chuyển = thứ tự bảng đang sắp xếp (design mục 8), nhưng không
  // phụ thuộc ô tìm kiếm — nếu không, lọc trùng tổ đang chọn sẽ làm thanh chuyển biến mất.
  const switcherTeams = useMemo(() => {
    const byKey = new Map();
    for (const team of Array.isArray(teams) ? teams : []) byKey.set(team.key, team);
    return sortRows(buildTeamRows(teams, previousTeamsKpi), sort)
      .map((row) => byKey.get(row.key))
      .filter(Boolean);
  }, [teams, previousTeamsKpi, sort]);

  const teamByKey = useMemo(() => {
    const map = new Map();
    for (const team of Array.isArray(teams) ? teams : []) map.set(team.key, team);
    return map;
  }, [teams]);

  const selectedTeam = expandedTeamKey ? teamByKey.get(expandedTeamKey) : null;

  // Tải lười tờ khai chi tiết (design mục 13). Trước E1 rows luôn đi kèm nên không fetch thật;
  // version = teams identity để cache xóa khi dữ liệu báo cáo mới về.
  const detailRowsApi = useReportDetailRows({ from, to, ruleId, version: teams });

  // Chọn từ bảng: cuộn thanh chuyển vào tầm nhìn (không smooth). Chọn từ thanh chuyển thì không cuộn.
  useEffect(() => {
    if (!scrollPendingRef.current || !expandedTeamKey) return;
    scrollPendingRef.current = false;
    const frame = requestAnimationFrame(() => {
      switcherRef.current?.scrollIntoView?.({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [expandedTeamKey]);

  const selectFromTable = (key) => {
    scrollPendingRef.current = true;
    onExpandTeam?.(key);
  };

  const handleHeaderClick = (key) => {
    // Cột đang active thì đảo chiều. Cột mới: văn bản (tên) xếp A→Z trước,
    // cột số xếp lớn→nhỏ trước — theo convention bảng dữ liệu xếp hạng.
    const direction = sort?.key === key
      ? (sort.direction === "desc" ? "asc" : "desc")
      : (key === "name" ? "asc" : "desc");
    onSortChange?.({ key, direction });
  };

  if (reportLoading) {
    return <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-text-secondary)]">Đang tải dữ liệu báo cáo…</p>;
  }
  if (reportError) {
    return <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-destructive)]">{reportError}</p>;
  }
  const hasTeams = Array.isArray(teams) && teams.length > 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[color:var(--ds-text-muted)]" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm tổ đội…"
            aria-label="Tìm tổ đội"
            className="w-56 rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] py-1.5 pl-8 pr-2 text-sm text-[color:var(--ds-text-primary)] focus:outline-none focus:ring-2 focus:ring-[color:var(--ds-accent-ring)] focus:ring-offset-0"
          />
        </div>

        <SegmentedControl
          label="Xem dạng"
          value={displayMode}
          onChange={(next) => onDisplayModeChange?.(next)}
          options={[
            { value: "table", label: "Bảng" },
            { value: "chart", label: "Biểu đồ" },
          ]}
        />

        <div className="ml-auto flex items-center gap-2">
          <span className="hidden text-[11px] text-[color:var(--ds-text-muted)] md:inline">Ctrl+P để in nhanh</span>
          <button
            type="button"
            onClick={() => onExportAll?.()}
            disabled={!canExport || exporting}
            className="inline-flex items-center rounded-full border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ds-text-inverse)] transition-colors hover:bg-[color:var(--ds-accent-strong)] disabled:cursor-not-allowed disabled:border-[color:var(--ds-border-subtle)] disabled:bg-[color:var(--ds-surface-muted)] disabled:text-[color:var(--ds-text-muted-soft)]"
          >
            {exporting ? "Đang xuất..." : "Xuất Excel"}
          </button>
        </div>
      </div>

      {displayMode === "chart" ? (
        <TeamKpiPanel
          teamList={teams}
          onSelectTeam={(team) => {
            onExpandTeam?.(team?.key || null);
            onDisplayModeChange?.("table");
          }}
          viewMode={chartViewMode}
          onViewModeChange={setChartViewMode}
        />
      ) : !hasTeams ? (
        <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-text-secondary)]">Chưa có dữ liệu tổ đội trong giai đoạn được chọn.</p>
      ) : (
        <>
          <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)]">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] text-xs text-[color:var(--ds-text-muted)]">
                  {SORTABLE_COLUMNS.map((column) => {
                    const active = sort?.key === column.key;
                    return (
                      <th
                        key={column.key}
                        aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
                        className={`px-3 py-2 font-medium ${column.align === "right" ? "text-right" : "text-left"}`}
                      >
                        <button
                          type="button"
                          onClick={() => handleHeaderClick(column.key)}
                          className="inline-flex items-center gap-0.5 rounded-sm font-medium text-inherit hover:text-[color:var(--ds-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
                        >
                          {column.label}
                          {active ? (
                            <span aria-hidden="true" className="text-[10px]">{sort.direction === "asc" ? "↑" : "↓"}</span>
                          ) : null}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const selected = expandedTeamKey === row.key;
                  return (
                    <tr
                      key={row.key || row.name}
                      tabIndex={0}
                      aria-selected={selected}
                      onClick={() => selectFromTable(row.key)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          selectFromTable(row.key);
                        }
                      }}
                      className={`cursor-pointer border-b border-[color:var(--ds-border-subtle)] hover:bg-ds-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] ${
                        selected ? "bg-[color:var(--ds-accent-soft)] shadow-[inset_3px_0_0_var(--ds-accent)]" : ""
                      }`}
                    >
                      <td className="px-3 py-2 font-medium text-[color:var(--ds-text-primary)]">{row.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatInt(row.members)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatInt(row.decls)}</td>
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
                        {row.countOnly ? "—" : signedDecimal(formatDecimal, row.adjust)}
                      </td>
                      <td
                        className="px-3 py-2 text-right font-medium tabular-nums"
                        title={row.countOnly ? "Quản lý: chỉ đếm số tờ" : undefined}
                      >
                        {row.countOnly ? "—" : formatDecimal(row.total)}
                      </td>
                      <td className="px-3 py-2"><ShareCell share={row.share} /></td>
                      <td className="px-3 py-2 text-right"><ChangeCell change={row.change} /></td>
                    </tr>
                  );
                })}
                {!rows.length ? (
                  <tr>
                    <td colSpan={SORTABLE_COLUMNS.length} className="px-3 py-6 text-center text-sm text-[color:var(--ds-text-muted)]">
                      Không có tổ đội nào khớp với tìm kiếm.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {selectedTeam ? (
            <div>
              <TeamSwitcher
                ref={switcherRef}
                teams={switcherTeams}
                selectedKey={expandedTeamKey}
                onSelectTeam={(key) => onExpandTeam?.(key)}
                onClose={() => onExpandTeam?.(null)}
                from={from}
                to={to}
                canExport={canExport}
                exporting={exporting}
                onExportTeam={(team) => onExportDetail?.(team)}
              />
              <div className="pt-3">
                <TeamDetail
                  team={selectedTeam}
                  leadName={teamLeads?.[normalizeName(selectedTeam?.name ?? "")] ?? ""}
                  from={from}
                  to={to}
                  previousTeams={previousTeams}
                  detailRows={detailRowsApi.getRows("team", {
                    ...selectedTeam,
                    // Trước E1 rows luôn đi kèm view model: coi như đã tải để hook không fetch thật.
                    rowsLoaded: selectedTeam.rowsLoaded ?? Array.isArray(selectedTeam.rows),
                  })}
                  onRetryRows={() => detailRowsApi.retry("team", selectedTeam?.key || selectedTeam?.name || "")}
                  onSelectMember={onSelectMember}
                  visibleColumns={columnVisibility}
                  onToggleColumnVisibility={onToggleColumnVisibility}
                  detailPageSize={detailPageSize}
                  detailPageSizeMode={detailPageSizeMode}
                  detailPageSizeCustomInput={detailPageSizeCustomInput}
                  onDetailPageSizeChange={onDetailPageSizeChange}
                  onDetailPageSizeCustomInputChange={onDetailPageSizeCustomInputChange}
                  formatInt={formatInt}
                  formatDecimal={formatDecimal}
                />
              </div>
            </div>
          ) : (
            <p className="text-sm text-[color:var(--ds-text-muted)]">
              Bấm một tổ trong bảng để xem chi tiết ngay bên dưới.
            </p>
          )}

          {Array.isArray(companyGroups) && companyGroups.length ? (
            <div className="border-t border-[color:var(--ds-border-subtle)] pt-2">
              <button
                type="button"
                aria-expanded={companiesOpen}
                onClick={() => setCompaniesOpen((value) => !value)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--ds-text-secondary)] hover:text-[color:var(--ds-text-primary)]"
              >
                {companiesOpen ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
                Doanh nghiệp theo tổ đội
              </button>
              {companiesOpen ? (
                <div className="mt-2">
                  <CompanySummaryTable rows={companyGroups} includeStaff includeTeam visibleColumns={columnVisibility} formatInt={formatInt} formatDecimal={formatDecimal} />
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export default ReportTeamsView;
