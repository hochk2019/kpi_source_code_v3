import React, { useEffect, useMemo, useState } from "react";

import { formatDisplayDate } from "../../../packages/domain/src/format.js";
import { CompanySummaryTable } from "@/components/reporting/CompanySummaryTable.jsx";
import { previousPeriodSuffix } from "@/components/reporting/overview/overviewMath.js";
import {
  DEFAULT_DETAIL_PAGE_SIZE,
  DETAIL_PAGE_SIZE_OPTIONS,
  formatDecimal as fallbackFormatDecimal,
  formatInt as fallbackFormatInt,
} from "@/components/reporting/reportingDetailUtils.js";
import { StaffHqTab } from "@/components/reporting/hq/StaffHqTab.jsx";
import { buildStaffHqModel } from "@/components/reporting/hq/staffHqModel.js";
import { DailyComboChart } from "@/components/reporting/shared/DailyComboChart.jsx";
import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import { AppDialogTitle } from "@/components/designSystem/primitives.jsx";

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

function decimal2(value) {
  return new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
}

function buildPersonStripItems({ staff, formatInt, formatDecimal }) {
  const stats = staff?.stats || {};
  const metrics = staff?.adjustmentMetrics || {};
  const countOnly = staff?.countOnly === true;

  const adjust = Number(metrics.totalPoints) || 0;
  const total = Number(stats.kpi) || 0;
  const kpiPure = total - adjust;
  const decls = Number(stats.decls) || 0;

  return [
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
      sub: !countOnly && decls ? `${decimal2(kpiPure / decls)} điểm mỗi tờ` : undefined,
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
      sub: `${formatInt(staff?.licensedDecls)} tờ có giấy phép`,
      title: staff?.licenseSummary || undefined,
    },
    {
      key: "co",
      label: "C/O",
      value: `${formatInt(stats.co ?? 0)} tờ`,
      sub: `${formatInt(stats.coLines ?? 0)} dòng`,
    },
  ];
}

function ComparisonPanel({ comparison, staffName, formatInt, formatDecimal }) {
  if (!comparison) return null;
  const rows = [
    { key: "decls", label: "Tờ khai", person: comparison.person?.decls, mean: comparison.mean?.decls, format: formatInt },
    { key: "kpi", label: "Điểm KPI", person: comparison.person?.kpi, mean: comparison.mean?.kpi, format: formatDecimal },
    { key: "perDecl", label: "Điểm mỗi tờ khai", person: comparison.person?.perDecl, mean: comparison.mean?.perDecl, format: decimal2 },
  ];
  return (
    <section className="rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
      <h3 className="border-b border-[color:var(--ds-border-subtle)] px-4 py-2 text-sm font-semibold text-[color:var(--ds-text-primary)]">
        {`So với trung bình ${comparison.teamName || "tổ"}`}
      </h3>
      <div className="space-y-3 px-4 py-3">
        {rows.map((row) => {
          const person = Number(row.person) || 0;
          const mean = Number(row.mean) || 0;
          const max = Math.max(person, mean, 0.0001);
          return (
            <div key={row.key} className="text-xs text-[color:var(--ds-text-secondary)]">
              <div>
                {row.label}:{" "}
                <b className="tabular-nums text-[color:var(--ds-text-primary)]">{row.format(person)}</b> so với{" "}
                <span className="tabular-nums">{row.format(mean)}</span>
              </div>
              <div className="mt-1 space-y-0.5">
                <div
                  className="h-1.5 rounded-sm bg-[color:var(--ds-chart-1)]"
                  style={{ width: `${Math.min(100, (person / max) * 100)}%` }}
                />
                <div
                  className="h-1.5 rounded-sm bg-[color:var(--ds-chart-5,var(--ds-border-strong))]"
                  style={{ width: `${Math.min(100, (mean / max) * 100)}%` }}
                />
              </div>
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[color:var(--ds-text-muted)]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-sm bg-[color:var(--ds-chart-1)]" />
            {staffName}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-sm bg-[color:var(--ds-chart-5,var(--ds-border-strong))]" />
            Trung bình tổ
          </span>
        </div>
      </div>
    </section>
  );
}

function StaffDeclarationTable({
  rows,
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
  const pageSize = Math.max(1, Number(detailPageSize) || DEFAULT_DETAIL_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const chunk = rows.slice(currentPage * pageSize, currentPage * pageSize + pageSize);
  const showItems = visibleColumns.items !== false;
  const showLicenses = visibleColumns.licenses !== false;
  const showCo = visibleColumns.co !== false;
  const showCoLines = visibleColumns.coLines !== false;
  const showLicenseCodes = visibleColumns.licenseCodes !== false;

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
              <th className="px-3 py-2 font-medium">Loại hình</th>
              <th className="px-3 py-2 font-medium">Nhập/Xuất</th>
              {showItems ? <th className="px-3 py-2 text-right font-medium">Mục hàng</th> : null}
              {showLicenses ? <th className="px-3 py-2 text-right font-medium">Số giấy phép</th> : null}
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
                .join("\n") || undefined;
              return (
                <tr
                  key={`${row.so_tk}-${globalIndex}`}
                  className={`border-b border-[color:var(--ds-border-subtle)] last:border-0 ${
                    globalIndex % 2 === 1 ? "bg-[color:var(--ds-surface-muted)]" : ""
                  }`}
                >
                  <td className="whitespace-nowrap px-3 py-1.5">{row.displayDate || formatDisplayDate(row.date)}</td>
                  <td className="px-3 py-1.5">{row.so_tk}</td>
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
            className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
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
              className="w-16 rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
            />
          ) : null}
          <span>dòng/trang</span>
        </span>
      </div>
    </div>
  );
}

function AdjustmentRowsTable({ rows, formatDecimal }) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto border border-[color:var(--ds-border-subtle)]">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] text-left text-xs text-[color:var(--ds-text-muted)]">
              <th className="px-3 py-2 font-medium">Ngày hoặc tháng</th>
              <th className="px-3 py-2 font-medium">Loại</th>
              <th className="px-3 py-2 text-right font-medium">Số lượng</th>
              <th className="px-3 py-2 text-right font-medium">Điểm</th>
              <th className="px-3 py-2 font-medium">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const month = typeof row.date === "string" && row.date.length >= 7 ? row.date.slice(0, 7) : "";
              const references = Array.isArray(row.adjustment?.references) ? row.adjustment.references : [];
              return (
                <tr key={`adj-${idx}`} className="border-b border-[color:var(--ds-border-subtle)] last:border-0">
                  <td className="whitespace-nowrap px-3 py-1.5 tabular-nums">
                    {row.adjustment?.serviceDate ? formatDisplayDate(row.adjustment.serviceDate) : month}
                  </td>
                  <td className="px-3 py-1.5">
                    {row.adjustment?.label || "—"}
                    {row.adjustment?.customerName && (
                      <span className="block text-xs text-ds-text-secondary">
                        Bên thuê {[row.adjustment.customerName, row.adjustment.customerTaxCode].filter(Boolean).join(" · ")}
                      </span>
                    )}
                    {row.adjustment?.beneficiaryTaxCode && (
                      <span className="block text-xs text-ds-text-secondary">
                        Doanh nghiệp được phục vụ {[row.adjustment.beneficiaryName, row.adjustment.beneficiaryTaxCode].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{row.adjustment?.quantity ?? "—"}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{signedDecimal(formatDecimal, Number(row.kpi) || 0)}</td>
                  <td className="px-3 py-1.5">{row.adjustment?.note || references.join(", ") || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <a href="?tab=adjustments" className="inline-block text-sm text-[color:var(--ds-accent)] underline-offset-2 hover:underline">
        Mở trang Điểm cộng trừ
      </a>
    </div>
  );
}

const TAB_KEYS = [
  { key: "companies", label: "Doanh nghiệp" },
  { key: "declarations", label: "Tờ khai" },
  { key: "adjustments", label: "Phiếu điểm" },
  { key: "hq", label: "Hải quan" },
];

// Nội dung dialog chi tiết nhân viên (spec report-page-upgrade design mục 9): header với hạng
// và động tác, điều hướng Người trước/sau, strip 7 ô của mục 8 cho người, biểu đồ theo ngày
// cạnh khối so với trung bình tổ, rồi bốn tab trong (doanh nghiệp, tờ khai, phiếu điểm, hải quan).
// Component này là PHẦN THÂN; vỏ AppDialog và focus-restore nằm ở ReportStaffView.
export function StaffDetailDialog({
  staff,
  detailRows = null,
  onRetryRows = null,
  offices = null,
  rank = null,
  move = null,
  rankedTotal = 0,
  comparison = null,
  navigation = null,
  declarationsHref = null,
  from,
  to,
  visibleColumns = {},
  onToggleColumnVisibility,
  detailPageSize,
  detailPageSizeMode,
  detailPageSizeCustomInput,
  onDetailPageSizeChange,
  onDetailPageSizeCustomInputChange,
  canExport = true,
  exportDisabledReason = "",
  exporting = false,
  onExport,
  formatInt = fallbackFormatInt,
  formatDecimal = fallbackFormatDecimal,
}) {
  const [tab, setTab] = useState("companies");
  useEffect(() => {
    setTab("companies");
  }, [staff?.key]);
  const hqModel = useMemo(() => buildStaffHqModel({ rows: staff?.rows, offices }), [staff?.rows, offices]);

  if (!staff) return null;

  const countOnly = staff.countOnly === true;
  const suffix = previousPeriodSuffix(from, to);
  const rows = Array.isArray(staff.rows) ? staff.rows : [];
  const declarationRows = rows.filter((row) => row && row.isAdjustment !== true);
  const adjustmentRows = rows.filter((row) => row && row.isAdjustment === true);
  const companies = Array.isArray(staff.companies) ? staff.companies : [];
  const counts = {
    companies: companies.length,
    declarations: declarationRows.length,
    adjustments: adjustmentRows.length,
    hq: hqModel.offices.length,
  };

  // cng-zba1: rows tải lười có thể đang tải hoặc lỗi — báo rõ trạng thái thay vì bảng
  // trống (lỗi mạng một lần trước đây làm dialog trống tới khi đổi kỳ). Đối xứng TeamDetail.
  const rowsGate =
    detailRows?.status === "loading" ? (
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
    ) : null;

  const stripItems = buildPersonStripItems({ staff, formatInt, formatDecimal });
  const teamLabel = staff.teamLabel || "Chưa gán tổ đội";

  let movementText = "";
  if (!countOnly && Number.isFinite(move) && move !== 0) {
    movementText = `, ${move > 0 ? "lên" : "xuống"} ${Math.abs(move)} hạng ${suffix}`;
  }
  const rankText = !countOnly && Number.isFinite(rank) ? ` · Hạng ${rank} trên ${rankedTotal} nhân viên${movementText}` : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-6 pb-3 pr-14 pt-6">
        <div>
          <AppDialogTitle className="sr-only">{`Chi tiết nhân viên: ${staff.name || "—"}`}</AppDialogTitle>
          <h2 className="text-lg font-semibold text-[color:var(--ds-text-primary)]">{staff.name || "—"}</h2>
          <p className="text-sm text-[color:var(--ds-text-secondary)]">
            {`${teamLabel}${rankText}`}
            {countOnly ? " · Chỉ đếm số tờ, không tính điểm" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {navigation ? (
            <>
              <button
                type="button"
                onClick={() => navigation.onPrev?.()}
                className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)]"
              >
                ‹ Người trước
              </button>
              <button
                type="button"
                onClick={() => navigation.onNext?.()}
                className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)]"
              >
                Người sau ›
              </button>
            </>
          ) : null}
          {declarationsHref ? (
            <a
              href={declarationsHref}
              className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-accent)] underline-offset-2 hover:bg-[color:var(--ds-surface-muted)] hover:underline"
            >
              {`Xem ${formatInt(staff.stats?.decls)} tờ khai`}
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => onExport?.()}
            disabled={!canExport || exporting}
            title={!canExport && exportDisabledReason ? exportDisabledReason : undefined}
            className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting ? "Đang xuất..." : "Xuất Excel"}
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-6 pb-6 pt-1">
        <StatStrip items={stripItems} />

        <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
          <section className="rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
            <h3 className="border-b border-[color:var(--ds-border-subtle)] px-4 py-2 text-sm font-semibold text-[color:var(--ds-text-primary)]">
              Theo ngày trong kỳ
            </h3>
            <div className="px-2 py-2">
              <DailyComboChart daily={staff.daily} height={190} animate={false} />
            </div>
          </section>
          {comparison ? (
            <ComparisonPanel comparison={comparison} staffName={staff.name || "—"} formatInt={formatInt} formatDecimal={formatDecimal} />
          ) : null}
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1" role="tablist" aria-label="Nhóm dữ liệu chi tiết">
            {TAB_KEYS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                onClick={() => setTab(item.key)}
                className={`rounded px-3 py-1.5 text-sm ${
                  tab === item.key
                    ? "bg-[color:var(--ds-accent-soft)] font-semibold text-[color:var(--ds-text-primary)]"
                    : "text-[color:var(--ds-text-secondary)] hover:bg-[color:var(--ds-surface-muted)]"
                }`}
              >
                {`${item.label} (${formatInt(counts[item.key])})`}
              </button>
            ))}
            <span className="ml-auto">
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="rounded border border-[color:var(--ds-border-subtle)] px-2 py-1 text-xs text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)]"
                  >
                    Cột hiển thị
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-56 rounded-md border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] p-2 shadow-md">
                  <div className="space-y-1 text-xs text-[color:var(--ds-text-secondary)]">
                    {COLUMN_VISIBILITY_OPTIONS.map((option) => (
                      <label key={option.key} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-[color:var(--ds-surface-muted)]">
                        <input
                          type="checkbox"
                          className="h-3 w-3"
                          checked={visibleColumns[option.key] !== false}
                          onChange={() => onToggleColumnVisibility?.(option.key)}
                        />
                        <span>{option.label}</span>
                      </label>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            </span>
          </div>

          {tab === "companies" ? (
            <CompanySummaryTable rows={companies} visibleColumns={visibleColumns} formatInt={formatInt} formatDecimal={formatDecimal} />
          ) : null}
          {tab === "declarations" ? (
            rowsGate ?? (
              <StaffDeclarationTable
                rows={declarationRows}
                visibleColumns={visibleColumns}
                formatInt={formatInt}
                formatDecimal={formatDecimal}
                detailPageSize={detailPageSize}
                detailPageSizeMode={detailPageSizeMode}
                detailPageSizeCustomInput={detailPageSizeCustomInput}
                onDetailPageSizeChange={onDetailPageSizeChange}
                onDetailPageSizeCustomInputChange={onDetailPageSizeCustomInputChange}
              />
            )
          ) : null}
          {tab === "adjustments" ? (
            rowsGate ??
            (adjustmentRows.length ? (
              <AdjustmentRowsTable rows={adjustmentRows} formatDecimal={formatDecimal} />
            ) : (
              <p className="border border-dashed border-[color:var(--ds-border-subtle)] px-4 py-3 text-center text-sm text-[color:var(--ds-text-secondary)]">
                Chưa có phiếu điểm nào trong giai đoạn được chọn.
              </p>
            ))
          ) : null}
          {tab === "hq" ? (
            rowsGate ?? (
              <StaffHqTab
                staff={staff}
                model={hqModel}
                from={from}
                to={to}
                formatInt={formatInt}
                formatDecimal={formatDecimal}
              />
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default StaffDetailDialog;
