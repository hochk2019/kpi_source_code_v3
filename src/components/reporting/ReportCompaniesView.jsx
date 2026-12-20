// View "Theo doanh nghiệp" của trang báo cáo (spec report-page-upgrade task D3,
// design mục 10; cng-h0te đồng bộ giao diện với view Theo nhân viên): dải 4 chỉ số, toolbar tìm kiếm + lọc mới + xuất Excel,
// bảng doanh nghiệp có phân trang. Sort/lọc/trang nằm trên URL do ReportViewer điều phối.

import { useMemo } from "react";

import { buildCompanyRows, buildCompanyStrip, filterCompanyRows } from "./companiesViewModel.js";
import { PAGE_SIZES, paginate } from "./pagination.js";
import { declarationsHref, mstHref } from "./shared/reportLinks.js";
import { StatStrip } from "./shared/StatStrip.jsx";

function formatInt(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("vi-VN");
}

function formatPercent1(value) {
  return `${Number(value).toFixed(1).replace(".", ",")}%`;
}

function formatPoints(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("vi-VN", { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

function compareValues(a, b) {
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return String(a ?? "").localeCompare(String(b ?? ""), "vi");
}

function sortRows(rows, sort) {
  const key = sort?.key || "kpi";
  const direction = sort?.direction === "asc" ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const result = compareValues(a?.[key], b?.[key]);
    if (result !== 0) return result * direction;
    return compareValues(a?.cong_ty, b?.cong_ty);
  });
}

const COLUMNS = [
  { key: "cong_ty", label: "Doanh nghiệp", align: "left" },
  { key: "mst", label: "MST", align: "left" },
  { key: "staff", label: "Nhân viên phụ trách", align: "left" },
  { key: "decls", label: "Tờ khai", align: "right" },
  { key: "share", label: "Tỷ trọng", align: "left", sortable: false },
  { key: "kpi", label: "Điểm KPI", align: "right" },
];

export function ReportCompaniesView({
  reportLoading = false,
  reportError = null,
  staff = [],
  companyInsights = null,
  totalDecls = 0,
  query = "",
  newOnly = false,
  sort = { key: "kpi", direction: "desc" },
  page = 1,
  size = 50,
  onQueryChange,
  onNewOnlyChange,
  onSortChange,
  onPageChange,
  onSizeChange,
  from,
  to,
  canExport = true,
  exporting = false,
  onExport,
  canAct = false,
}) {
  const allRows = useMemo(() => buildCompanyRows(staff, companyInsights), [staff, companyInsights]);
  const filtered = useMemo(() => filterCompanyRows(allRows, { q: query, newOnly }), [allRows, query, newOnly]);
  const sorted = useMemo(() => sortRows(filtered, sort), [filtered, sort]);
  const strip = useMemo(() => buildCompanyStrip(filtered, totalDecls), [filtered, totalDecls]);
  const paging = paginate(filtered.length, page, size);
  const pageRows = sorted.slice(paging.start, paging.end);

  const handleSortClick = (key) => {
    if (!onSortChange) return;
    if (sort?.key === key) {
      onSortChange({ key, direction: sort.direction === "asc" ? "desc" : "asc" });
    } else {
      onSortChange({ key, direction: key === "cong_ty" || key === "mst" || key === "staff" ? "asc" : "desc" });
    }
  };

  if (reportError) {
    return <p className="text-sm text-[color:var(--ds-text-muted)]">Không tải được dữ liệu báo cáo.</p>;
  }
  if (reportLoading) {
    return <p className="text-sm text-[color:var(--ds-text-muted)]">Đang tải dữ liệu báo cáo…</p>;
  }

  return (
    <div className="flex flex-col gap-3" data-testid="report-companies-view">
      <StatStrip
        items={[
          { key: "count", label: "Doanh nghiệp có tờ khai", value: formatInt(strip.count), sub: "trong kỳ" },
          { key: "new", label: "Mới trong kỳ", value: formatInt(strip.newCount), sub: "lần đầu có tờ khai" },
          { key: "top5", label: "5 doanh nghiệp lớn nhất", value: formatPercent1(strip.topFiveShare), sub: "số tờ khai của kỳ" },
          { key: "noStaff", label: "Chưa gán nhân viên", value: formatInt(strip.withoutStaff), sub: "doanh nghiệp" },
        ]}
      />

      <section className="overflow-hidden rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
        <div className="flex flex-wrap items-center gap-3 border-b border-[color:var(--ds-border-subtle)] px-3 py-2.5">
          <input
            type="text"
            value={query}
            onChange={(event) => onQueryChange?.(event.target.value)}
            placeholder="Tìm tên doanh nghiệp hoặc MST…"
            aria-label="Tìm doanh nghiệp"
            className="w-72 max-w-full rounded border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-3 py-1.5 text-sm text-[color:var(--ds-text-primary)] placeholder:text-[color:var(--ds-text-muted)] focus:border-[color:var(--ds-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
          />
          <label className="flex items-center gap-2 text-sm text-[color:var(--ds-text-primary)]">
            <input
              type="checkbox"
              checked={newOnly}
              onChange={(event) => onNewOnlyChange?.(event.target.checked)}
              className="h-4 w-4 accent-[var(--ds-accent)]"
            />
            Chỉ doanh nghiệp mới
          </label>
          <span className="ml-auto" />
          <button
            type="button"
            onClick={() => onExport?.()}
            disabled={!canExport || exporting}
            className="inline-flex items-center rounded-full border border-[color:var(--ds-border-strong)] bg-[color:var(--ds-accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ds-text-inverse)] transition-colors hover:bg-[color:var(--ds-accent-strong)] disabled:cursor-not-allowed disabled:border-[color:var(--ds-border-subtle)] disabled:bg-[color:var(--ds-surface-muted)] disabled:text-[color:var(--ds-text-muted-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
          >
            {exporting ? "Đang xuất…" : "Xuất Excel"}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[color:var(--ds-border-strong)] bg-[color:var(--ds-surface-muted)] text-left text-xs text-[color:var(--ds-text-muted)]">
                {COLUMNS.map((column) => (
                  <th key={column.key} className={`whitespace-nowrap px-3 py-2 font-medium ${column.align === "right" ? "text-right" : ""}`}>
                    {column.sortable === false ? (
                      column.label
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSortClick(column.key)}
                        className="rounded hover:text-[color:var(--ds-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
                      >
                        {column.label}
                        {sort?.key === column.key ? (sort.direction === "asc" ? " ↑" : " ↓") : ""}
                      </button>
                    )}
                  </th>
                ))}
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => {
                const share = totalDecls > 0 ? (row.decls / totalDecls) * 100 : 0;
                return (
                  <tr key={row.key} className="border-b border-[color:var(--ds-border-subtle)] last:border-0 hover:bg-[color:var(--ds-surface-muted)]">
                    <td className="px-3 py-2">
                      <span className="font-medium text-[color:var(--ds-text-primary)]">{row.cong_ty}</span>
                      {row.isNew === true ? (
                        <span className="ml-2 rounded-full bg-[color:var(--ds-accent-soft,var(--ds-surface-muted))] px-2 py-0.5 text-xs text-[color:var(--ds-accent)]">mới</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-[color:var(--ds-text-muted)]">{row.mst}</td>
                    <td className="px-3 py-2 text-[color:var(--ds-text-primary)]">{row.staff}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-[color:var(--ds-text-primary)]">{formatInt(row.decls)}</td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-[color:var(--ds-surface-muted)]">
                          <span
                            className="block h-full rounded-full bg-[color:var(--ds-accent)]"
                            style={{ width: `${Math.min(100, share)}%` }}
                          />
                        </span>
                        <span className="tabular-nums text-[color:var(--ds-text-primary)]">{formatPercent1(Math.round(share * 10) / 10)}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-[color:var(--ds-text-primary)]">{formatPoints(row.kpi)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">
                      <span className="inline-flex items-center gap-3">
                        <a
                          href={declarationsHref({ from, to, q: row.mst || row.cong_ty })}
                          className="rounded text-[color:var(--ds-accent)] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
                        >
                          Xem tờ khai
                        </a>
                        {canAct ? (
                          <a
                            href={mstHref({ q: row.mst || row.cong_ty })}
                            className="rounded text-[color:var(--ds-accent)] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
                          >
                            Mở Gán MST
                          </a>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!pageRows.length ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-[color:var(--ds-text-muted)]">
                    Không có doanh nghiệp nào khớp bộ lọc
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {filtered.length ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-[color:var(--ds-border-subtle)] px-3 py-2.5 text-sm text-[color:var(--ds-text-muted)]">
            <span>{`Hiển thị ${paging.start + 1} đến ${paging.end} trên ${formatInt(filtered.length)} doanh nghiệp`}</span>
            <span className="ml-auto" />
            <label htmlFor="companies-page-size">Số dòng mỗi trang</label>
            <select
              id="companies-page-size"
              aria-label="Số dòng mỗi trang"
              value={paging.size}
              onChange={(event) => onSizeChange?.(Number(event.target.value))}
              className="rounded-md border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-2 py-1 text-sm text-[color:var(--ds-text-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
            >
              {PAGE_SIZES.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={paging.page <= 1}
              onClick={() => onPageChange?.(paging.page - 1)}
              className="rounded-md border border-[color:var(--ds-border-subtle)] px-2 py-1 text-sm text-[color:var(--ds-text-primary)] disabled:opacity-50 hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
            >
              ‹ Trang trước
            </button>
            <span className="tabular-nums">{`Trang ${paging.page} / ${paging.pages}`}</span>
            <button
              type="button"
              disabled={paging.page >= paging.pages}
              onClick={() => onPageChange?.(paging.page + 1)}
              className="rounded-md border border-[color:var(--ds-border-subtle)] px-2 py-1 text-sm text-[color:var(--ds-text-primary)] disabled:opacity-50 hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))]"
            >
              Trang sau ›
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

export default ReportCompaniesView;
