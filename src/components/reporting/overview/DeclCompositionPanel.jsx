import React, { useMemo } from "react";
import { ReportTooltipBox } from "@/components/reporting/shared/ReportTooltip.jsx";

// DeclCompositionPanel — "Cơ cấu tờ khai" (spec ui-refresh-2026 task 2.5, design 4.1):
// một thanh xếp chồng nhập/xuất với legend + số lượng; bên dưới 5 loại hình
// dùng nhiều nhất dạng hàng xếp hạng nhỏ; tooltip có số lượng và tỷ trọng.
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const pctFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function pct(part, total) {
  return total > 0 ? (part / total) * 100 : 0;
}

function CompositionRow({ code, decls, total, index }) {
  const widthPct = total > 0 ? Math.max(0, Math.min(100, (decls / total) * 100)) : 0;
  const share = pct(decls, total);
  return (
    <li className="group relative flex items-center gap-2.5 px-2 py-1" tabIndex={0}>
      <span
        className="w-4 shrink-0 text-right text-xs leading-5 text-[color:var(--ds-text-muted)]"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {index + 1}
      </span>
      <span className="w-12 shrink-0 truncate text-[13px] font-medium leading-5 text-[color:var(--ds-text-primary)]">{code}</span>
      <span className="block h-1 flex-1 rounded-full bg-[color:var(--ds-surface-muted)]" aria-hidden="true">
        <span
          data-testid="loai-hinh-bar"
          className="block h-1 rounded-full bg-[color:var(--ds-chart-2,var(--ds-chart-1))]"
          style={{ width: `${widthPct}%` }}
        />
      </span>
      <span className="shrink-0 text-[13px] font-semibold leading-5 text-[color:var(--ds-text-primary)]" style={{ fontVariantNumeric: "tabular-nums" }}>
        {intFormat.format(decls)}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-6 top-full z-30 mt-1 hidden group-hover:block group-focus-within:block"
      >
        <ReportTooltipBox
          title={`Loại hình ${code}`}
          lines={[
            { key: "decls", text: `Tờ khai: ${intFormat.format(decls)}` },
            { key: "share", text: `Tỷ trọng: ${pctFormat.format(share)}%` },
          ]}
        />
      </span>
    </li>
  );
}

export function DeclCompositionPanel({ importCount = 0, exportCount = 0, loaiHinh = [] }) {
  const total = importCount + exportCount;
  const topLoaiHinh = useMemo(() => (Array.isArray(loaiHinh) ? loaiHinh.slice(0, 5) : []), [loaiHinh]);
  const loaiHinhTotal = useMemo(
    () => (Array.isArray(loaiHinh) ? loaiHinh.reduce((sum, item) => sum + (Number(item.decls) || 0), 0) : 0),
    [loaiHinh],
  );

  if (total <= 0 && topLoaiHinh.length === 0) {
    return (
      <section
        aria-label="Cơ cấu tờ khai"
        className="rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
      >
        <h2 className="mb-2 text-sm font-semibold text-[color:var(--ds-text-primary)]" style={{ fontFamily: "var(--font-display)" }}>
          Cơ cấu tờ khai
        </h2>
        <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">Chưa có tờ khai trong kỳ</p>
      </section>
    );
  }

  const importPct = pct(importCount, total);
  const exportPct = pct(exportCount, total);

  return (
    <section
      aria-label="Cơ cấu tờ khai"
      className="rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3"
    >
      <h2 className="mb-2 text-sm font-semibold text-[color:var(--ds-text-primary)]" style={{ fontFamily: "var(--font-display)" }}>
        Cơ cấu tờ khai
      </h2>
      <div
        role="img"
        aria-label={`Nhập ${intFormat.format(importCount)} tờ khai (${pctFormat.format(importPct)}%), xuất ${intFormat.format(exportCount)} tờ khai (${pctFormat.format(exportPct)}%)`}
        className="flex h-3 w-full overflow-hidden rounded-full bg-[color:var(--ds-surface-muted)]"
      >
        {importCount > 0 ? (
          <span data-testid="stack-import" className="block h-full bg-[color:var(--ds-chart-1)]" style={{ width: `${importPct}%` }} />
        ) : null}
        {exportCount > 0 ? (
          <span data-testid="stack-export" className="block h-full bg-[color:var(--ds-chart-3,var(--ds-chart-2))]" style={{ width: `${exportPct}%` }} />
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1.5 text-xs text-[color:var(--ds-text-secondary)]">
          <span className="inline-block h-2 w-2 rounded-full bg-[color:var(--ds-chart-1)]" aria-hidden="true" />
          <span className="font-medium text-[color:var(--ds-text-primary)]">Nhập</span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>{intFormat.format(importCount)}</span>
          <span className="text-[color:var(--ds-text-muted)]">({pctFormat.format(importPct)}%)</span>
        </span>
        <span className="flex items-center gap-1.5 text-xs text-[color:var(--ds-text-secondary)]">
          <span className="inline-block h-2 w-2 rounded-full bg-[color:var(--ds-chart-3,var(--ds-chart-2))]" aria-hidden="true" />
          <span className="font-medium text-[color:var(--ds-text-primary)]">Xuất</span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>{intFormat.format(exportCount)}</span>
          <span className="text-[color:var(--ds-text-muted)]">({pctFormat.format(exportPct)}%)</span>
        </span>
      </div>
      {topLoaiHinh.length > 0 ? (
        <ul className="mt-2 flex flex-col" aria-label="Loại hình dùng nhiều nhất">
          {topLoaiHinh.map((item, index) => (
            <CompositionRow key={item.code} code={item.code} decls={item.decls} total={loaiHinhTotal} index={index} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
