import React, { useMemo } from "react";
import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { ReportTooltipBox } from "@/components/reporting/shared/ReportTooltip.jsx";
import {
  assignLoaiHinhColors,
  buildOfficeSegments,
} from "@/components/reporting/overview/officeFingerprint.js";

// DeclCompositionPanel — "Cơ cấu tờ khai" (spec ui-refresh-2026 task 2.5, design 4.1;
// sửa đổi 2026-12-11 theo quyết định của Lan: bỏ hẳn 5 hàng xếp hạng loại hình vì trùng
// vai trò với thanh loại hình theo chi cục — panel chỉ giữ thanh xếp chồng nhập/xuất
// với legend + số lượng và mục cơ quan hải quan).
// Sửa đổi 2026-12-12 theo quyết định của Lan: danh sách chi cục giãn tự động lấp đầy chiều
// cao ô lưới thay vì cố định "top 5 + hàng gộp". Cơ chế giống "Nhân viên dẫn đầu" (design 6.2):
// chiều cao do CSS quyết định, không đo bằng JavaScript — từ 1024px panel nằm tuyệt đối trong ô
// lưới của cha (cao đúng bằng ô bên cạnh), mỗi hàng chi cục cao 28px xếp cột, hàng nào không vừa
// tràn sang cột phụ bị overflow ẩn nên không bao giờ có hàng bị cắt nửa. Mỗi chi cục là một hàng
// riêng (không còn hàng gộp "Chi cục khác"); footer "Xem tất cả N chi cục" sang tab Theo hải quan.
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const pctFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Tran an toan chong du lieu ban (ma_hq rac tao hang tram chi cuc); thuc te mot ky chi co vai chuc.
const MAX_OFFICE_ROWS = 30;

function pct(part, total) {
  return total > 0 ? (part / total) * 100 : 0;
}

// Hang "dau van tay" chi cuc (spec hq-office-stats D5, design muc 4): rank, ma_hq mono +
// ten hien thi (truncate, day du trong title), thanh nhieu mau theo ty trong loai hinh,
// tong canh phai. Tooltip ReportTooltipBox nhu cac hang loai hinh.
// li bat buoc w-full + flex-none: moi cot wrap rong dung bang be ngang danh sach nen cot phu
// (cho cac hang khong vua) luon bi overflow cat tron ven — khong bao gio lo mot nua hang.
function OfficeRow({ office, index, colors }) {
  const segments = buildOfficeSegments(office.loaiHinh, office.decls, colors);
  const totalText = intFormat.format(office.decls);
  const tooltipTitle = office.maHq
    ? `${office.maHq} · ${office.displayName} — ${totalText} tờ khai`
    : `${office.displayName} — ${totalText} tờ khai`;
  const lines = (office.loaiHinh || []).map((item) => ({
    key: item.code,
    text: `${item.code}: ${intFormat.format(item.decls)} tờ khai (${pctFormat.format(pct(item.decls, office.decls))}%)`,
  }));

  const rowLabel = (
    <span
      className="truncate text-[13px] font-medium leading-5 text-[color:var(--ds-text-primary)]"
      title={office.maHq ? `${office.maHq} · ${office.displayName}` : office.displayName}
    >
      {office.maHq ? (
        <span className="mr-1.5 font-mono text-xs font-normal text-[color:var(--ds-text-muted)]">{office.maHq}</span>
      ) : null}
      {office.displayName}
    </span>
  );

  return (
    <li
      className="group relative grid w-full flex-none grid-cols-[16px_minmax(72px,180px)_minmax(48px,1fr)_auto] items-center gap-2.5 px-2 py-1"
      tabIndex={0}
    >
      <span
        className="shrink-0 text-right text-xs leading-5 text-[color:var(--ds-text-muted)]"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {index + 1}
      </span>
      {rowLabel}
      <span className="flex h-2 min-w-0 overflow-hidden rounded-full bg-[color:var(--ds-surface-muted)]" aria-hidden="true">
        {segments.map((seg, segIndex) => (
          <span
            key={seg.code || `khac-${segIndex}`}
            data-testid="office-segment"
            className="block h-full"
            style={{ width: `${seg.widthPct}%`, backgroundColor: `var(--ds-chart-${seg.colorIndex})` }}
          />
        ))}
      </span>
      <span className="shrink-0 text-right text-[13px] font-semibold leading-5 text-[color:var(--ds-text-primary)]" style={{ fontVariantNumeric: "tabular-nums" }}>
        {totalText}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-6 top-full z-30 mt-1 hidden group-hover:block group-focus-within:block"
      >
        <ReportTooltipBox title={tooltipTitle} lines={lines} />
      </span>
    </li>
  );
}

export function DeclCompositionPanel({ importCount = 0, exportCount = 0, offices, onViewAll }) {
  const total = importCount + exportCount;
  // spec hq-office-stats D5: an hoan toan khi khong co du lieu chi cuc (panel y nhu cu).
  // Moi chi cuc mot hang rieng theo thu tu read model (decls giam dan), cat tran MAX_OFFICE_ROWS.
  const officeRows = useMemo(
    () => (Array.isArray(offices) && offices.length > 0 ? offices.slice(0, MAX_OFFICE_ROWS) : []),
    [offices],
  );
  const officeColors = useMemo(() => assignLoaiHinhColors(offices || []), [offices]);
  // officeColors theo thu tu chen khoa = thu tu share giam dan trong assignLoaiHinhColors;
  // legend lay nhieu nhat 5 loai hinh dau (design muc 4).
  const officeLegend = useMemo(() => Object.entries(officeColors).slice(0, 5), [officeColors]);

  if (total <= 0 && officeRows.length === 0) {
    return (
      <section
        aria-label="Cơ cấu tờ khai"
        className="rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3 lg:absolute lg:inset-0"
      >
        <PanelTitle title="Cơ cấu tờ khai" caption="trong kỳ" className="mb-2" />
        <p className="px-2 py-4 text-center text-[13px] text-[color:var(--ds-text-muted)]">Chưa có tờ khai trong kỳ</p>
      </section>
    );
  }

  const importPct = pct(importCount, total);
  const exportPct = pct(exportCount, total);

  return (
    <section
      aria-label="Cơ cấu tờ khai"
      className="flex flex-col rounded-[8px] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3 lg:absolute lg:inset-0"
    >
      <PanelTitle title="Cơ cấu tờ khai" caption="trong kỳ" className="mb-2" />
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
      {officeRows.length > 0 ? (
        <div className="mt-3.5 flex min-h-0 flex-1 flex-col border-t border-[color:var(--ds-surface-muted)] pt-2.5">
          <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
            <span className="text-[13px] font-semibold text-[color:var(--ds-text-primary)]">Cơ quan hải quan</span>
            <small className="text-xs text-[color:var(--ds-text-muted)]">trong kỳ</small>
          </div>
          <div className="mb-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            {officeLegend.map(([code, colorIndex]) => (
              <span key={code} className="flex items-center gap-1.5 text-xs text-[color:var(--ds-text-secondary)]">
                <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: `var(--ds-chart-${colorIndex})` }} aria-hidden="true" />
                <span>{code}</span>
              </span>
            ))}
          </div>
          <div data-testid="office-fill-clip" className="h-48 min-h-0 lg:h-auto lg:flex-1">
            <ul className="flex h-full flex-col flex-wrap content-start overflow-hidden" aria-label="Cơ quan hải quan trong kỳ">
              {officeRows.map((office, index) => (
                <OfficeRow
                  key={office.maHq || "chua-ro-chi-cuc"}
                  office={office}
                  index={index}
                  colors={officeColors}
                />
              ))}
            </ul>
          </div>
          {onViewAll ? (
            <button
              type="button"
              onClick={onViewAll}
              className="mt-2 shrink-0 self-start rounded-[5px] px-1.5 py-1 text-xs font-medium text-[color:var(--ds-accent)] hover:bg-[color:var(--ds-accent-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ds-accent)]"
            >
              Xem tất cả {intFormat.format(offices.length)} chi cục
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
