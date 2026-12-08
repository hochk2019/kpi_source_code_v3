import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { normalizeName } from "@/lib/store.js";

import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { CompanySummaryTable } from "@/components/reporting/CompanySummaryTable.jsx";
import { TeamKpiPanel } from "@/components/reporting/overview/TeamKpiPanel.jsx";
import { formatChange } from "@/components/reporting/overview/overviewMath.js";
import {
  DEFAULT_DETAIL_PAGE_SIZE,
  DETAIL_PAGE_SIZE_OPTIONS,
  formatDecimal as fallbackFormatDecimal,
  formatInt as fallbackFormatInt,
} from "@/components/reporting/reportingDetailUtils.js";
import { ReportTooltip } from "@/components/reporting/shared/ReportTooltip.jsx";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import { sortRows } from "@/components/reporting/sortRows.js";
import { buildTeamMiniTrend, buildTeamRows } from "@/components/reporting/teamsViewModel.js";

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

const COLUMN_VISIBILITY_OPTIONS = [
  { key: "items", label: "Mục hàng" },
  { key: "licenses", label: "Số giấy phép" },
  { key: "co", label: "Tờ khai C/O" },
  { key: "coLines", label: "Dòng C/O" },
  { key: "licenseCodes", label: "Mã giấy phép" },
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

function TeamMiniTrend({ rows, from, to }) {
  const trend = useMemo(() => buildTeamMiniTrend(rows, { from, to }), [rows, from, to]);
  if (!trend.points.length) {
    return <p className="text-xs text-[color:var(--ds-text-muted)]">Chưa có dữ liệu xu hướng trong kỳ.</p>;
  }
  return (
    <div data-testid="mini-trend" className="h-28 w-full max-w-xl" aria-label="Xu hướng điểm KPI của tổ trong kỳ">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={trend.points} margin={{ top: 4, right: 8, bottom: 0, left: -18 }}>
          <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} width={48} />
          <Tooltip
            content={
              <ReportTooltip
                buildContent={(point) => ({
                  title: point?.label ?? "",
                  lines: [
                    { key: "kpi", text: `Điểm KPI: ${new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(point?.kpi) || 0)}` },
                    { key: "decls", text: `Tờ khai: ${new Intl.NumberFormat("vi-VN").format(Number(point?.decls) || 0)}` },
                  ],
                })}
              />
            }
          />
          <Line type="monotone" dataKey="kpi" stroke="var(--ds-chart-1, var(--ds-accent))" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function TeamMembersTable({ members, formatInt, formatDecimal, onSelectMember }) {
  const columnCount = 5;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-[color:var(--ds-border-subtle)] text-left text-xs text-[color:var(--ds-text-muted)]">
            <th className="px-3 py-2 font-medium">Nhân viên</th>
            <th className="px-3 py-2 text-right font-medium">Tờ khai</th>
            <th className="px-3 py-2 text-right font-medium">Điểm KPI</th>
            <th className="px-3 py-2 text-right font-medium">Cộng trừ</th>
            <th className="px-3 py-2 text-right font-medium">Tổng</th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => {
            const total = Number(member.stats?.kpi) || 0;
            const adjust = Number(member.adjustmentMetrics?.totalPoints) || 0;
            return (
              <tr
                key={member.key || member.name}
                tabIndex={0}
                onClick={() => onSelectMember?.(member)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectMember?.(member);
                  }
                }}
                className="cursor-pointer border-b border-[color:var(--ds-border-subtle)] last:border-0 hover:bg-ds-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
                title="Mở view Theo nhân viên của người này"
              >
                <td className="px-3 py-1.5 font-medium text-[color:var(--ds-text-primary)]">{member.name}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{formatInt(member.stats?.decls)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{formatDecimal(total - adjust)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{signedDecimal(formatDecimal, adjust)}</td>
                <td className="px-3 py-1.5 text-right font-medium tabular-nums">{formatDecimal(total)}</td>
              </tr>
            );
          })}
          {members.length === 0 ? (
            <tr>
              <td className="px-3 py-4 text-center text-[color:var(--ds-text-muted)]" colSpan={columnCount}>
                Chưa có thành viên nào trong tổ đội này.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

function TeamStatStrip({ team, visibleColumns, formatInt, formatDecimal }) {
  const stats = team.stats || {};
  const metrics = team.adjustmentMetrics || {};
  const items = [
    { label: "Mục hàng", value: formatInt(stats.items) },
    { label: "Số giấy phép", value: formatInt(stats.licenses) },
    { label: "Tờ khai nhập", value: formatInt(stats.import) },
    { label: "Tờ khai xuất", value: formatInt(stats.export) },
  ];
  if (visibleColumns.co !== false) items.push({ label: "Tờ khai có C/O", value: formatInt(stats.co ?? 0) });
  if (visibleColumns.coLines !== false) items.push({ label: "Dòng C/O", value: formatInt(stats.coLines ?? 0) });
  if (visibleColumns.licenseCodes !== false) {
    items.push({ label: "Mã giấy phép", value: team.licenseSummary || "—", small: true });
  }
  const adjustPoints = Number(metrics.totalPoints || 0);
  const adjustLines = (Array.isArray(team.adjustmentTotals) ? team.adjustmentTotals : [])
    .filter((item) => Number(item?.points))
    .map((item) => `${item.label}: ${formatDecimal(item.points)}`);
  items.push({
    label: "Điểm cộng trừ",
    value: signedDecimal(formatDecimal, adjustPoints),
    small: metrics.entryCount
      ? `${formatInt(metrics.positive || 0)} cộng • ${formatInt(metrics.negative || 0)} trừ`
      : "Chưa có điều chỉnh",
    title: adjustLines.length ? adjustLines.join("\n") : "Chưa có điều chỉnh",
  });

  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {items.map((item) => (
        <div key={item.label} title={item.title || undefined} className="min-w-[7rem]">
          <dt className="text-xs uppercase tracking-wide text-[color:var(--ds-text-muted)]">{item.label}</dt>
          <dd className="font-semibold tabular-nums text-[color:var(--ds-text-primary)]">{item.value}</dd>
          {item.small ? <dd className="text-[11px] text-[color:var(--ds-text-muted)]">{item.small}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function TeamDeclarationTable({
  team,
  visibleColumns,
  formatInt,
  formatDecimal,
  detailPageSize,
  detailPageSizeMode = "preset",
  detailPageSizeCustomInput = "",
  onDetailPageSizeChange,
  onDetailPageSizeCustomInputChange,
}) {
  const [page, setPage] = useState(0);
  const rows = Array.isArray(team.rows) ? team.rows : [];
  const pageSize = Math.max(1, Number(detailPageSize) || DEFAULT_DETAIL_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const chunk = rows.slice(currentPage * pageSize, currentPage * pageSize + pageSize);
  const showItems = visibleColumns.items !== false;
  const showLicenses = visibleColumns.licenses !== false;
  const showCo = visibleColumns.co !== false;
  const showCoLines = visibleColumns.coLines !== false;
  const showLicenseCodes = visibleColumns.licenseCodes !== false;
  const colCount = 8 + (showItems ? 1 : 0) + (showLicenses ? 1 : 0) + (showCo ? 1 : 0) + (showCoLines ? 1 : 0) + (showLicenseCodes ? 1 : 0);

  if (!rows.length) {
    return (
      <p className="border border-dashed border-[color:var(--ds-border-subtle)] px-4 py-3 text-center text-sm text-[color:var(--ds-text-secondary)]">
        Chưa có tờ khai nào trong giai đoạn được chọn.
      </p>
    );
  }

  const start = currentPage * pageSize + 1;
  const end = start + chunk.length - 1;

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)]">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] text-left text-xs text-[color:var(--ds-text-muted)]">
              <th className="px-3 py-2 font-medium">Ngày</th>
              <th className="px-3 py-2 font-medium">Số tờ khai</th>
              <th className="px-3 py-2 font-medium">Nhân viên</th>
              <th className="px-3 py-2 font-medium">Loại hình</th>
              <th className="px-3 py-2 font-medium">Nhập/Xuất</th>
              {showItems ? <th className="px-3 py-2 text-right font-medium">Mục hàng</th> : null}
              {showLicenses ? <th className="px-3 py-2 text-right font-medium">Số GP</th> : null}
              {showCo ? <th className="px-3 py-2 text-center font-medium">C/O</th> : null}
              {showCoLines ? <th className="px-3 py-2 text-right font-medium">Dòng C/O</th> : null}
              {showLicenseCodes ? <th className="px-3 py-2 font-medium">Mã giấy phép</th> : null}
              <th className="px-3 py-2 text-right font-medium">Điểm KPI</th>
              <th className="px-3 py-2 font-medium">MST</th>
              <th className="px-3 py-2 font-medium">Công ty</th>
            </tr>
          </thead>
          <tbody>
            {chunk.map((row, idx) => {
              const globalIndex = start - 1 + idx;
              const licenseLabel = row.licenseSummary || "—";
              const licenseTooltip = [
                licenseLabel !== "—" ? `Áp dụng: ${licenseLabel}` : "",
                row.licenseExcludedSummary ? `Loại trừ: ${row.licenseExcludedSummary}` : "",
              ]
                .filter(Boolean)
                .join("\n") || "—";
              return (
                <tr
                  key={`${row.so_tk}-${globalIndex}`}
                  className={`border-b border-[color:var(--ds-border-subtle)] last:border-0 ${
                    globalIndex % 2 === 1 ? "bg-[color:var(--ds-surface-muted)]" : ""
                  }`}
                >
                  <td className="px-3 py-1.5 whitespace-nowrap">{row.displayDate || formatDisplayDate(row.date)}</td>
                  <td className="px-3 py-1.5">{row.so_tk}</td>
                  <td className="px-3 py-1.5">{row.nhan_vien || ""}</td>
                  <td className="px-3 py-1.5">{row.loai_hinh || ""}</td>
                  <td className="px-3 py-1.5">{row.isExport ? "Xuất" : "Nhập"}</td>
                  {showItems ? <td className="px-3 py-1.5 text-right tabular-nums">{formatInt(row.num_items)}</td> : null}
                  {showLicenses ? <td className="px-3 py-1.5 text-right tabular-nums">{formatInt(row.licenses)}</td> : null}
                  {showCo ? <td className="px-3 py-1.5 text-center">{row.hasCO ? "Có" : "Không"}</td> : null}
                  {showCoLines ? <td className="px-3 py-1.5 text-right tabular-nums">{formatInt(row.coLineCount || 0)}</td> : null}
                  {showLicenseCodes ? (
                    <td className="px-3 py-1.5" title={licenseTooltip}>
                      {licenseLabel}
                    </td>
                  ) : null}
                  <td className="px-3 py-1.5 text-right tabular-nums">{formatDecimal(row.kpi)}</td>
                  <td className="px-3 py-1.5">{row.mst || ""}</td>
                  <td className="px-3 py-1.5">{row.cong_ty || ""}</td>
                </tr>
              );
            })}
            {!chunk.length ? (
              <tr>
                <td colSpan={colCount} className="px-3 py-4 text-center text-[color:var(--ds-text-muted)]">
                  Không còn tờ khai ở trang này.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--ds-text-secondary)]">
        <span className="tabular-nums">
          {formatInt(start)}-{formatInt(end)} / {formatInt(rows.length)}
        </span>
        {rows.length > pageSize ? (
          <>
            <button
              type="button"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
              className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages - 1}
              onClick={() => setPage(currentPage + 1)}
              className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sau
            </button>
            <span>
              Trang {formatInt(currentPage + 1)} / {formatInt(totalPages)}
            </span>
          </>
        ) : null}
        <span className="ml-auto inline-flex items-center gap-1.5">
          <select
            aria-label="Số tờ khai chi tiết mỗi trang"
            value={detailPageSizeMode === "custom" ? "custom" : String(detailPageSize)}
            onChange={onDetailPageSizeChange}
            className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus:outline-none"
          >
            {DETAIL_PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
            <option value="custom">Tuỳ chỉnh...</option>
          </select>
          {detailPageSizeMode === "custom" ? (
            <input
              type="number"
              min="1"
              aria-label="Nhập số dòng tuỳ chỉnh"
              value={detailPageSizeCustomInput}
              onChange={onDetailPageSizeCustomInputChange}
              className="w-16 rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus:outline-none"
            />
          ) : null}
          <span>dòng/trang</span>
        </span>
      </div>
    </div>
  );
}

function TeamDetailExpansion({
  team,
  teamLeads,
  from,
  to,
  formatInt,
  formatDecimal,
  visibleColumns,
  onToggleColumnVisibility,
  detailPageSize,
  detailPageSizeMode,
  detailPageSizeCustomInput,
  onDetailPageSizeChange,
  onDetailPageSizeCustomInputChange,
  canExport,
  exporting,
  onExportDetail,
  onSelectMember,
}) {
  const members = Array.isArray(team.members) ? team.members : [];
  const leadName = teamLeads?.[normalizeName(team?.name ?? "")] ?? "";
  return (
    <div className="space-y-4 px-4 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[color:var(--ds-text-primary)]">Tổ đội: {team.name}</p>
          {leadName ? (
            <p className="text-xs text-[color:var(--ds-text-muted)]">Trưởng tổ: {leadName}</p>
          ) : null}
          <p className="text-xs text-[color:var(--ds-text-muted)]">
            Thành viên: {members.length ? members.map((m) => m.name).filter(Boolean).join(", ") : "Chưa có"}
          </p>
        </div>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onExportDetail?.(team);
          }}
          disabled={!canExport || exporting}
          className="ml-auto inline-flex items-center rounded-full border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ds-text-inverse)] transition-colors hover:bg-[color:var(--ds-accent-strong)] disabled:cursor-not-allowed disabled:border-[color:var(--ds-border-subtle)] disabled:bg-[color:var(--ds-surface-muted)] disabled:text-[color:var(--ds-text-disabled)]"
        >
          {exporting ? "Đang xuất..." : "Xuất Excel tổ này"}
        </button>
      </div>

      <TeamMiniTrend rows={team.rows} from={from} to={to} />

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-muted)]">Nhân viên</p>
          <TeamMembersTable members={members} formatInt={formatInt} formatDecimal={formatDecimal} onSelectMember={onSelectMember} />
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-muted)]">Chỉ số trong kỳ</p>
          <TeamStatStrip team={team} visibleColumns={visibleColumns} formatInt={formatInt} formatDecimal={formatDecimal} />
        </div>
      </div>

      {Array.isArray(team.companies) && team.companies.length ? (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--ds-text-muted)]">Doanh nghiệp của tổ</p>
          <CompanySummaryTable rows={team.companies} includeStaff visibleColumns={visibleColumns} formatInt={formatInt} formatDecimal={formatDecimal} />
        </div>
      ) : null}

      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-[color:var(--ds-text-secondary)]">
          <span className="font-semibold text-[color:var(--ds-text-primary)]">Tờ khai chi tiết</span>
          {COLUMN_VISIBILITY_OPTIONS.map((option) => {
            const checked = visibleColumns[option.key] !== false;
            return (
              <label key={option.key} className="flex cursor-pointer items-center gap-1 rounded border border-[color:var(--ds-border-subtle)] px-2 py-0.5">
                <input type="checkbox" className="h-3 w-3" checked={checked} onChange={() => onToggleColumnVisibility?.(option.key)} />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
        <TeamDeclarationTable
          team={team}
          visibleColumns={visibleColumns}
          formatInt={formatInt}
          formatDecimal={formatDecimal}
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

export function ReportTeamsView({
  teamLeads,
  reportLoading,
  reportError,
  teams,
  previousTeamsKpi,
  companyGroups = [],
  from,
  to,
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

  const rows = useMemo(() => {
    const built = buildTeamRows(teams, previousTeamsKpi);
    const needle = normalizeName(search.trim());
    const filtered = needle
      ? built.filter((row) => normalizeName(row.name).includes(needle))
      : built;
    return sortRows(filtered, sort);
  }, [teams, previousTeamsKpi, search, sort]);

  const teamByKey = useMemo(() => {
    const map = new Map();
    for (const team of Array.isArray(teams) ? teams : []) map.set(team.key, team);
    return map;
  }, [teams]);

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
            className="inline-flex items-center rounded-full border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ds-text-inverse)] transition-colors hover:bg-[color:var(--ds-accent-strong)] disabled:cursor-not-allowed disabled:border-[color:var(--ds-border-subtle)] disabled:bg-[color:var(--ds-surface-muted)] disabled:text-[color:var(--ds-text-disabled)]"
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
                <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-xs text-[color:var(--ds-text-muted)]">
                  {SORTABLE_COLUMNS.map((column) => {
                    const active = sort?.key === column.key;
                    const ariaSort = active ? (sort.direction === "asc" ? "ascending" : "descending") : "none";
                    return (
                      <th
                        key={column.key}
                        aria-sort={ariaSort}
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
                  const expanded = expandedTeamKey === row.key;
                  const team = teamByKey.get(row.key);
                  return (
                    <React.Fragment key={row.key || row.name}>
                      <tr
                        tabIndex={0}
                        aria-expanded={expanded}
                        onClick={() => onExpandTeam?.(expanded ? null : row.key)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onExpandTeam?.(expanded ? null : row.key);
                          }
                        }}
                        className={`cursor-pointer border-b border-[color:var(--ds-border-subtle)] hover:bg-ds-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] ${
                          expanded ? "bg-[color:var(--ds-surface-muted)]" : ""
                        }`}
                      >
                        <td className="px-3 py-2 font-medium text-[color:var(--ds-text-primary)]">
                          <span className="inline-flex items-center gap-1.5">
                            {expanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
                            {row.name}
                          </span>
                        </td>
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
                      {expanded && team ? (
                        <tr className="border-b border-[color:var(--ds-border-strong)]">
                          <td colSpan={SORTABLE_COLUMNS.length} className="bg-[color:var(--ds-surface-card)] p-0">
                            <TeamDetailExpansion
                              team={team}
                              teamLeads={teamLeads}
                              from={from}
                              to={to}
                              formatInt={formatInt}
                              formatDecimal={formatDecimal}
                              visibleColumns={columnVisibility}
                              onToggleColumnVisibility={onToggleColumnVisibility}
                              detailPageSize={detailPageSize}
                              detailPageSizeMode={detailPageSizeMode}
                              detailPageSizeCustomInput={detailPageSizeCustomInput}
                              onDetailPageSizeChange={onDetailPageSizeChange}
                              onDetailPageSizeCustomInputChange={onDetailPageSizeCustomInputChange}
                              canExport={canExport}
                              exporting={exporting}
                              onExportDetail={onExportDetail}
                              onSelectMember={onSelectMember}
                            />
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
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
