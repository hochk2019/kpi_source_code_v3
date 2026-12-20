// ReportHqView — view "Theo hai quan" (spec hq-office-stats D6, design muc 5 + mockup da duyet).
// Mot strip co vien chia divider (khong phai the card): tong to khai ky, chi cuc nhieu nhat,
// chi cuc it nhat. Bang xep hang liet ke TAT CA chi cuc (khong gop "Chi cuc khac" nhu panel
// tong quan), pseudo-office "Chua ro chi cuc" canh tranh xep hang binh thuong — trung thuc
// ve do bao phu du lieu. Khong co cot loi/diem tru: quyet dinh D2 cua Lan.
import { Fragment, useMemo, useState } from "react";

import { ChevronRight } from "lucide-react";

import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";

import { buildHqStrip, buildHqRows, hasPseudoOffice } from "./hqViewModel.js";

const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const pctFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function formatSharePct(sharePct) {
  return `${pctFormat.format(sharePct)}%`;
}

// Mot o cua strip: nhan nho phia tren, gia tri lon, dong phu nho ben duoi — dung nguon
// ngon ngu cua KeyNumbersStrip (mot khung vien, chia divider, khong phai the roi).
function StripCell({ label, value, sub, title }) {
  return (
    <div className="min-w-0 flex-1 border-l border-[color:var(--ds-border-subtle)] px-4 py-3 first:border-l-0">
      <span className="block text-xs text-[color:var(--ds-text-muted)]">{label}</span>
      <span
        className="mt-0.5 block truncate text-lg font-semibold leading-6 text-[color:var(--ds-text-primary)]"
        style={{ fontVariantNumeric: "tabular-nums" }}
        title={title}
      >
        {value}
      </span>
      <span className="mt-0.5 block truncate text-xs text-[color:var(--ds-text-muted)]" title={sub}>
        {sub}
      </span>
    </div>
  );
}

function stripSub(office) {
  if (!office) return "";
  return `${intFormat.format(office.decls)} tờ · ${formatSharePct((Number(office.share) || 0) * 100)}`;
}

// Skeleton loading khop layout cuoi (design 5 muc 4): mot strip 3 o + khung bang voi cac
// hang cho dat bang pulse — nguoi dung thay dung hinh dang noi dung sap hien thay vi man hinh trong.
function HqSkeleton() {
  return (
    <div className="flex flex-col gap-4" data-testid="hq-skeleton" aria-hidden="true">
      <span className="sr-only">Đang tải dữ liệu báo cáo…</span>
      <div
        data-testid="hq-skeleton-strip"
        className="flex flex-wrap rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]"
      >
        {[0, 1, 2].map((cell) => (
          <div
            key={cell}
            className="min-w-0 flex-1 border-l border-[color:var(--ds-border-subtle)] px-4 py-3 first:border-l-0"
          >
            <div className="h-3 w-20 animate-pulse rounded bg-[color:var(--ds-surface-muted)]" />
            <div className="mt-1.5 h-5 w-28 animate-pulse rounded bg-[color:var(--ds-surface-muted)]" />
            <div className="mt-1.5 h-3 w-16 animate-pulse rounded bg-[color:var(--ds-surface-muted)]" />
          </div>
        ))}
      </div>
      <div
        data-testid="hq-skeleton-table"
        className="rounded-lg border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-3 py-2"
      >
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center gap-3 border-b border-[color:var(--ds-border-subtle)] py-2.5 last:border-0">
            <div className="h-3.5 w-4 animate-pulse rounded bg-[color:var(--ds-surface-muted)]" />
            <div className="h-3.5 w-40 animate-pulse rounded bg-[color:var(--ds-surface-muted)]" />
            <div className="ml-auto h-3.5 w-10 animate-pulse rounded bg-[color:var(--ds-surface-muted)]" />
            <div className="h-3.5 w-12 animate-pulse rounded bg-[color:var(--ds-surface-muted)]" />
            <div className="h-2 w-[130px] animate-pulse rounded-full bg-[color:var(--ds-surface-muted)]" />
            <div className="h-3.5 w-24 animate-pulse rounded bg-[color:var(--ds-surface-muted)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportHqView({ reportLoading, reportError, offices, from, to, onSelectStaff, onRetry }) {
  const rows = useMemo(() => buildHqRows(offices), [offices]);
  const strip = useMemo(() => buildHqStrip(offices), [offices]);
  const showFootnote = useMemo(() => hasPseudoOffice(offices), [offices]);
  // Trang thai mo rong la noi bo va tam thoi (khong dua len URL): nguoi dung bat/tat de xem
  // chi tiet loai hinh + deep link cua tung chi cuc; mo nhieu hang cung luc duoc.
  const [expandedKeys, setExpandedKeys] = useState(() => new Set());

  const toggleExpanded = (rowKey) => {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(rowKey)) {
        next.delete(rowKey);
      } else {
        next.add(rowKey);
      }
      return next;
    });
  };

  if (reportLoading) {
    return <HqSkeleton />;
  }
  if (reportError) {
    return (
      <div className="flex flex-col items-center gap-3 px-2 py-8">
        <p className="text-center text-sm text-[color:var(--ds-destructive)]">{reportError}</p>
        {onRetry ? (
          <button
            type="button"
            onClick={() => onRetry()}
            className="rounded-md border border-[color:var(--ds-border-subtle)] px-3 py-1.5 text-sm text-[color:var(--ds-text-primary)] hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent)]"
          >
            Thử lại
          </button>
        ) : null}
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div data-testid="report-hq-view" className="flex flex-col gap-4">
        <p className="px-2 py-8 text-center text-sm text-[color:var(--ds-text-secondary)]">Chưa có tờ khai trong kỳ</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="report-hq-view">
      <div
        data-testid="hq-strip"
        className="flex flex-wrap rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]"
      >
        <StripCell
          label="Tờ khai trong kỳ"
          value={intFormat.format(strip.totalDecls)}
          sub={`tại ${intFormat.format(strip.officeCount)} chi cục`}
        />
        <StripCell
          label="Chi cục nhiều nhất"
          value={strip.busiest?.displayName || "—"}
          sub={stripSub(strip.busiest)}
          title={strip.busiest?.displayName}
        />
        <StripCell
          label="Chi cục ít nhất"
          value={strip.leastBusy?.displayName || "—"}
          sub={stripSub(strip.leastBusy)}
          title={strip.leastBusy?.displayName}
        />
      </div>

      <section className="rounded-lg border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[color:var(--ds-border-subtle)] text-left text-xs text-[color:var(--ds-text-muted)]">
                <th className="w-10 px-3 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Cơ quan hải quan</th>
                <th className="px-3 py-2 text-right font-medium">Tờ khai</th>
                <th className="px-3 py-2 text-right font-medium">Tỷ trọng</th>
                <th className="px-3 py-2 font-medium">Cơ cấu loại hình</th>
                <th className="px-3 py-2 font-medium">Nhân viên khai nhiều nhất</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const rowKey = row.maHq === "" ? "__none__" : row.maHq;
                const expanded = expandedKeys.has(rowKey);
                return (
                  <Fragment key={rowKey}>
                    <tr
                      tabIndex={0}
                      aria-expanded={expanded}
                      onClick={() => toggleExpanded(rowKey)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          toggleExpanded(rowKey);
                        }
                      }}
                      className={`cursor-pointer border-b border-[color:var(--ds-border-subtle)] hover:bg-[color:var(--ds-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--ds-accent-ring,var(--ds-accent))] ${
                        expanded ? "bg-[color:var(--ds-surface-muted)]" : ""
                      }`}
                    >
                      <td
                        className="px-3 py-2 text-right text-xs text-[color:var(--ds-text-muted)]"
                        style={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        {index + 1}
                      </td>
                      <td className="max-w-[220px] px-3 py-2">
                        <span className="flex items-center gap-1">
                          <ChevronRight
                            size={13}
                            aria-hidden="true"
                            data-testid={`hq-chevron-${rowKey}`}
                            className={`shrink-0 transform text-[color:var(--ds-text-muted)] transition-transform duration-150 ${
                              expanded ? "rotate-90" : ""
                            }`}
                          />
                          <span
                            className="truncate text-[13px] font-medium text-[color:var(--ds-text-primary)]"
                            title={row.maHq ? `${row.maHq} · ${row.displayName}` : row.displayName}
                          >
                            <span className="mr-1.5 font-mono text-xs font-normal text-[color:var(--ds-text-muted)]">
                              {row.maHq || "—"}
                            </span>
                            {row.displayName}
                          </span>
                        </span>
                      </td>
                      <td
                        className="px-3 py-2 text-right text-[13px] font-semibold text-[color:var(--ds-text-primary)]"
                        style={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        {intFormat.format(row.decls)}
                      </td>
                      <td className="px-3 py-2 text-right text-[13px] text-[color:var(--ds-text-secondary)]" style={{ fontVariantNumeric: "tabular-nums" }}>
                        {formatSharePct(row.sharePct)}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          data-testid={`hq-mini-track-${rowKey}`}
                          className="flex h-2 w-[130px] overflow-hidden rounded-full bg-[color:var(--ds-surface-muted)]"
                          aria-hidden="true"
                        >
                          {row.segments.map((seg, segIndex) => (
                            <span
                              key={seg.code || `khac-${segIndex}`}
                              data-segment={seg.code || "khac"}
                              className="block h-full"
                              style={{ width: `${seg.widthPct}%`, backgroundColor: `var(--ds-chart-${seg.colorIndex})` }}
                            />
                          ))}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {row.topStaff ? (
                          <span className="whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                onSelectStaff?.({ key: row.topStaff.staffKey, name: row.topStaff.staffName });
                              }}
                              className="text-[13px] text-[color:var(--ds-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent)]"
                            >
                              {row.topStaff.staffName}
                            </button>{" "}
                            <span className="text-xs text-[color:var(--ds-text-muted)]" style={{ fontVariantNumeric: "tabular-nums" }}>
                              ({intFormat.format(row.topStaff.decls)})
                            </span>
                          </span>
                        ) : (
                          <span className="text-[13px] text-[color:var(--ds-text-muted)]">—</span>
                        )}
                      </td>
                    </tr>
                    {expanded ? (
                      <tr data-testid={`hq-expansion-${rowKey}`} className="border-b border-[color:var(--ds-border-subtle)] last:border-0">
                        <td colSpan={6} className="bg-[color:var(--ds-surface-card)] px-3 py-2.5">
                          <div className="flex flex-col gap-1.5 pl-7">
                            {row.loaiHinh.map((item) => {
                              const itemSharePct = row.decls > 0 ? ((Number(item.decls) || 0) / row.decls) * 100 : 0;
                              return (
                                <div key={item.code} className="flex items-center gap-2 text-[13px]">
                                  <span
                                    aria-hidden="true"
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: `var(--ds-chart-${item.colorIndex})` }}
                                  />
                                  <span className="font-mono text-xs text-[color:var(--ds-text-primary)]">{item.code}</span>
                                  <span className="text-[color:var(--ds-text-secondary)]" style={{ fontVariantNumeric: "tabular-nums" }}>
                                    {intFormat.format(item.decls)} tờ khai ({formatSharePct(itemSharePct)})
                                  </span>
                                </div>
                              );
                            })}
                            <div className="mt-1 border-t border-[color:var(--ds-border-subtle)] pt-2">
                              <a
                                href={declarationsHref({ from, to, hq: row.maHq === "" ? "__none__" : row.maHq })}
                                onClick={(event) => event.stopPropagation()}
                                className="text-[13px] text-[color:var(--ds-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ds-accent)]"
                              >
                                Xem {intFormat.format(row.decls)} tờ khai tại {row.displayName} trong kỳ →
                              </a>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {showFootnote ? (
        <p className="text-xs text-[color:var(--ds-text-muted)]">
          Thống kê cơ quan hải quan chỉ tính tờ khai lưu từ khi tính năng ra mắt; tờ khai cũ chưa có dữ liệu chi cục.
        </p>
      ) : null}
    </div>
  );
}
