import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { CompanySummaryTable } from "@/components/reporting/CompanySummaryTable.jsx";
import { formatChange, percentChange, previousPeriodSuffix } from "@/components/reporting/overview/overviewMath.js";
import {
  DEFAULT_DETAIL_PAGE_SIZE,
  DETAIL_PAGE_SIZE_OPTIONS,
  formatDecimal as fallbackFormatDecimal,
  formatInt as fallbackFormatInt,
} from "@/components/reporting/reportingDetailUtils.js";
import { DailyComboChart } from "@/components/reporting/shared/DailyComboChart.jsx";
import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";

const COLUMN_VISIBILITY_OPTIONS = [
  { key: "items", label: "Mục hàng" },
  { key: "licenses", label: "Số giấy phép" },
  { key: "co", label: "Tờ khai C/O" },
  { key: "coLines", label: "Dòng C/O" },
  { key: "licenseCodes", label: "Mã giấy phép" },
];

function signedDecimal(formatDecimal, value) {
  if (!Number.isFinite(value) || value === 0) return formatDecimal(0);
  return `${value > 0 ? "+" : "−"}${formatDecimal(Math.abs(value))}`;
}

// Bảy ô chỉ số của strip chi tiết tổ (design mục 8). Tổ countOnly: ba ô điểm hiển thị "—"
// và ô Tờ khai mang dòng phụ "Chỉ đếm số tờ, không tính điểm".
function buildTeamStripItems({ team, previousTeams, from, to, formatInt, formatDecimal }) {
  const stats = team?.stats || {};
  const metrics = team?.adjustmentMetrics || {};
  const countOnly = team?.countOnly === true;

  const adjust = Number(metrics.totalPoints) || 0;
  const total = Number(stats.kpi) || 0;
  const kpiPure = total - adjust;

  const prevList = Array.isArray(previousTeams) ? previousTeams : [];
  const prev = prevList.find((entry) => entry?.key === team?.key);
  const kpiChange = prev ? percentChange(total, Number(prev.kpi) || 0) : null;
  const suffix = previousPeriodSuffix(from, to);

  const items = [
    {
      key: "decls",
      label: "Tờ khai",
      value: formatInt(stats.decls),
      sub: countOnly
        ? "Chỉ đếm số tờ, không tính điểm"
        : `${formatInt(stats.import)} nhập · ${formatInt(stats.export)} xuất`,
    },
    {
      key: "kpi",
      label: "Điểm KPI",
      value: countOnly ? "—" : formatDecimal(kpiPure),
      sub: !countOnly && kpiChange !== null && formatChange(kpiChange)
        ? `${formatChange(kpiChange)} ${suffix}`
        : undefined,
    },
    {
      key: "adjust",
      label: "Điểm cộng trừ",
      value: countOnly ? "—" : signedDecimal(formatDecimal, adjust),
      sub: countOnly
        ? undefined
        : metrics.entryCount
          ? `${formatInt(metrics.positive || 0)} cộng · ${formatInt(metrics.negative || 0)} trừ`
          : "Chưa có phiếu",
    },
    {
      key: "total",
      label: "Tổng điểm",
      value: countOnly ? "—" : formatDecimal(total),
    },
    {
      key: "items",
      label: "Mục hàng",
      value: formatInt(stats.items),
    },
    {
      key: "licenses",
      label: "Giấy phép",
      value: formatInt(stats.licenses),
      sub: `${formatInt(team?.licensedDecls)} tờ có giấy phép`,
      title: team?.licenseSummary || undefined,
    },
    {
      key: "co",
      label: "C/O",
      value: `${formatInt(stats.co ?? 0)} tờ`,
      sub: `${formatInt(stats.coLines ?? 0)} dòng`,
    },
  ];
  return items;
}

function TeamMembersTable({ members, formatInt, formatDecimal, onSelectMember }) {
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
                className="cursor-pointer border-b border-[color:var(--ds-border-subtle)] last:border-0 hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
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
              <td className="px-3 py-4 text-center text-[color:var(--ds-text-muted)]" colSpan={5}>
                Chưa có thành viên nào trong tổ đội này.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

// Bảng tờ khai chi tiết tải theo yêu cầu: phân trang và hiển thị cột nằm trong bảng này
// (design mục 8: các điều khiển chuyển vào bảng tờ khai on-demand).
function TeamDeclarationTable({
  rows,
  visibleColumns,
  formatInt,
  formatDecimal,
  detailPageSize,
  detailPageSizeMode = "preset",
  detailPageSizeCustomInput = "",
  onDetailPageSizeChange,
  onDetailPageSizeCustomInputChange,
  onToggleColumnVisibility,
}) {
  const [page, setPage] = useState(0);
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
      <div className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--ds-text-secondary)]">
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
            className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent-ring)]"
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
              className="w-16 rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent-ring)]"
            />
          ) : null}
          <span>dòng/trang</span>
        </span>
      </div>
    </div>
  );
}

// Chi tiết một tổ dưới bảng tổ đội (spec report-page-upgrade design mục 8): một dòng đầu
// (tên, trưởng tổ, số nhân viên — KHÔNG còn dòng "Thành viên:"), strip 7 ô, biểu đồ theo ngày
// cạnh bảng nhân viên, rồi hai bảng tải theo yêu cầu (doanh nghiệp của tổ, tờ khai chi tiết).
export function TeamDetail({
  team,
  leadName = "",
  from,
  to,
  previousTeams = [],
  detailRows = { status: "ready", rows: [] },
  onRetryRows,
  onSelectMember,
  visibleColumns = {},
  onToggleColumnVisibility,
  detailPageSize = DEFAULT_DETAIL_PAGE_SIZE,
  detailPageSizeMode = "preset",
  detailPageSizeCustomInput = "",
  onDetailPageSizeChange,
  onDetailPageSizeCustomInputChange,
  formatInt = fallbackFormatInt,
  formatDecimal = fallbackFormatDecimal,
  animate = false,
}) {
  const [companiesOpen, setCompaniesOpen] = useState(false);
  const [rowsOpen, setRowsOpen] = useState(false);

  const members = Array.isArray(team?.members) ? team.members : [];
  const companies = Array.isArray(team?.companies) ? team.companies : [];
  const declsCount = Number(team?.stats?.decls) || 0;
  const stripItems = buildTeamStripItems({ team, previousTeams, from, to, formatInt, formatDecimal });

  const rows = detailRows?.status === "ready"
    ? (Array.isArray(detailRows.rows) ? detailRows.rows : [])
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-base font-semibold text-[color:var(--ds-text-primary)]">{team?.name}</h3>
        {leadName ? (
          <span className="text-sm text-[color:var(--ds-text-secondary)]">Trưởng tổ: {leadName}</span>
        ) : null}
        <span className="text-sm text-[color:var(--ds-text-muted)]">{formatInt(members.length)} nhân viên</span>
      </div>

      <StatStrip items={stripItems} />

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div>
          <DailyComboChart daily={team?.daily} animate={animate} />
        </div>
        <div>
          <TeamMembersTable members={members} formatInt={formatInt} formatDecimal={formatDecimal} onSelectMember={onSelectMember} />
        </div>
      </div>

      {companies.length ? (
        <div>
          <button
            type="button"
            aria-expanded={companiesOpen}
            onClick={() => setCompaniesOpen((value) => !value)}
            className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--ds-text-secondary)] hover:text-[color:var(--ds-text-primary)]"
          >
            {companiesOpen ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
            Xem doanh nghiệp của tổ ({formatInt(companies.length)})
          </button>
          {companiesOpen ? (
            <div className="mt-2">
              <CompanySummaryTable rows={companies} includeStaff visibleColumns={visibleColumns} formatInt={formatInt} formatDecimal={formatDecimal} />
            </div>
          ) : null}
        </div>
      ) : null}

      <div>
        <button
          type="button"
          aria-expanded={rowsOpen}
          onClick={() => setRowsOpen((value) => !value)}
          className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--ds-text-secondary)] hover:text-[color:var(--ds-text-primary)]"
        >
          {rowsOpen ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
          Xem {formatInt(declsCount)} tờ khai chi tiết
        </button>
        {rowsOpen ? (
          <div className="mt-2">
            {detailRows?.status === "loading" ? (
              <p className="px-2 py-4 text-center text-sm text-[color:var(--ds-text-secondary)]">Đang tải…</p>
            ) : detailRows?.status === "error" ? (
              <p className="px-2 py-4 text-center text-sm text-[color:var(--ds-text-secondary)]">
                Không tải được tờ khai. Bấm Thử lại.{" "}
                <button
                  type="button"
                  onClick={() => onRetryRows?.()}
                  className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs font-medium text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)]"
                >
                  Thử lại
                </button>
              </p>
            ) : (
              <TeamDeclarationTable
                rows={rows}
                visibleColumns={visibleColumns}
                formatInt={formatInt}
                formatDecimal={formatDecimal}
                detailPageSize={detailPageSize}
                detailPageSizeMode={detailPageSizeMode}
                detailPageSizeCustomInput={detailPageSizeCustomInput}
                onDetailPageSizeChange={onDetailPageSizeChange}
                onDetailPageSizeCustomInputChange={onDetailPageSizeCustomInputChange}
                onToggleColumnVisibility={onToggleColumnVisibility}
              />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default TeamDetail;
