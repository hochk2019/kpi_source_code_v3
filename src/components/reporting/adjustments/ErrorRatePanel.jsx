import React from "react";
import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";
import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";

// R3 — lỗi trên 100 tờ khai theo nhân viên hoặc tổ đội (spec report-adjustments-stats design mục 5):
// tách lỗi nhân viên / lỗi khách hàng; ô tỉ lệ cao hơn gấp đôi mức chung (và > 0) được tô màu cảnh báo.
// Chế độ xem nằm ở URL param errBy do cha giữ.
const BY_OPTIONS = [
  { value: "staff", label: "Nhân viên" },
  { value: "team", label: "Tổ đội" },
];

const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
// Tỉ lệ 1 số lẻ theo locale vi-VN (dấu phẩy) — đồng nhất với formatDecimal/formatInt của trang báo cáo.
const rateFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function RateCell({ errors, rate, totalRate }) {
  const hot = rate !== null && rate > 0 && totalRate !== null && totalRate > 0 && rate > totalRate * 2;
  return (
    <td
      className={`px-2 py-1 text-right tabular-nums ${hot ? "bg-[color:var(--ds-warning-soft)]" : ""}`}
      title={hot ? "Cao hơn gấp đôi mức chung" : undefined}
    >
      <span className="text-[color:var(--ds-text-secondary)]">{intFormat.format(errors)}</span>
      <span className={`ml-1 text-xs ${hot ? "font-semibold text-[color:var(--ds-warning-text)]" : "text-[color:var(--ds-text-muted)]"}`}>
        {rate === null ? "—" : rateFormat.format(rate)}
      </span>
    </td>
  );
}

export function ErrorRatePanel({ staffRates, teamRates, by = "staff", onByChange, onSelectStaff }) {
  const data = by === "team" ? teamRates : staffRates;
  const rows = data?.rows || [];
  const total = data?.total || { decls: 0, staffErrors: 0, staffRate: null, customerErrors: 0, customerRate: null };
  return (
    <section className="flex min-h-0 flex-col rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <PanelTitle
          level={3}
          title="Lỗi trên 100 tờ khai"
          caption="Sửa, huỷ hoặc hoàn thuế do lỗi, tính theo số tờ khai ghi trên phiếu đã duyệt"
        />
        <SegmentedControl label="Xem theo" options={BY_OPTIONS} value={by} onChange={onByChange} />
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-[color:var(--ds-text-muted)]">Chưa có phiếu lỗi nào trong kỳ.</p>
      ) : (
        <div className="mt-2 min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-[color:var(--ds-text-muted)]">
                <th className="px-2 py-1 font-medium">{by === "team" ? "Tổ đội" : "Nhân viên"}</th>
                <th className="px-2 py-1 text-right font-medium">Tờ khai</th>
                <th className="px-2 py-1 text-right font-medium">Lỗi nhân viên</th>
                <th className="px-2 py-1 text-right font-medium">Lỗi khách hàng</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="h-9 border-t border-[color:var(--ds-border-subtle)]">
                  <td className="max-w-40 truncate px-2 py-1 text-[color:var(--ds-text-primary)]">
                    {by === "staff" && onSelectStaff ? (
                      <button
                        type="button"
                        onClick={() => onSelectStaff(row.key)}
                        className="truncate hover:text-[color:var(--ds-primary)] hover:underline underline-offset-2"
                      >
                        {row.name}
                      </button>
                    ) : (
                      row.name
                    )}
                  </td>
                  <td className="px-2 py-1 text-right tabular-nums text-[color:var(--ds-text-secondary)]">{intFormat.format(row.decls)}</td>
                  <RateCell errors={row.staffErrors} rate={row.staffRate} totalRate={total.staffRate} />
                  <RateCell errors={row.customerErrors} rate={row.customerRate} totalRate={total.customerRate} />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[color:var(--ds-border-strong,var(--ds-text-muted))] text-xs font-medium">
                <td className="px-2 py-1.5 text-[color:var(--ds-text-secondary)]">Mức chung</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-[color:var(--ds-text-secondary)]">{intFormat.format(total.decls)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-[color:var(--ds-text-secondary)]">
                  {total.staffRate === null ? "—" : rateFormat.format(total.staffRate)}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums text-[color:var(--ds-text-secondary)]">
                  {total.customerRate === null ? "—" : rateFormat.format(total.customerRate)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

export default ErrorRatePanel;
