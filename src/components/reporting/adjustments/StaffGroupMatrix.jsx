import React from "react";
import { PanelTitle } from "@/components/reporting/shared/PanelTitle.jsx";

// R4 — ma trận nhân viên × nhóm phiếu (spec report-adjustments-stats design mục 5):
// ô xanh điểm cộng, ô đỏ điểm trừ, đậm nhạt theo |điểm| ÷ maxAbs (12%–60% qua color-mix);
// chữ trong ô giữ màu chữ chính để đủ tương phản. Ô trống để trống. Cột đầu sticky khi cuộn ngang.
function cellTint(points, maxAbs) {
  if (!points || !maxAbs) return undefined;
  const strength = 12 + (Math.min(Math.abs(points) / maxAbs, 1) * 48);
  const token = points > 0 ? "var(--ds-success)" : "var(--ds-destructive)";
  return `color-mix(in srgb, ${token} ${Math.round(strength)}%, transparent)`;
}

export function StaffGroupMatrix({ matrix, formatDecimal }) {
  const groups = matrix?.groups || [];
  const rows = matrix?.rows || [];
  const maxAbs = matrix?.maxAbs || 0;
  return (
    <section className="rounded-[var(--ds-radius-lg,10px)] border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-card)] px-4 py-3">
      <PanelTitle
        level={3}
        title="Nhân viên × nhóm phiếu"
        caption="Điểm ròng của phiếu đã duyệt; màu càng đậm điểm càng lớn"
      />
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-[color:var(--ds-text-muted)]">Chưa có phiếu đã duyệt nào trong kỳ.</p>
      ) : (
        <div className="mt-2 max-h-96 overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-[color:var(--ds-text-muted)]">
                <th className="sticky left-0 z-10 min-w-36 bg-[color:var(--ds-surface-card)] px-2 py-1 font-medium">Nhân viên</th>
                {groups.map((group) => (
                  <th key={group.key} className="min-w-24 px-2 py-1 text-right font-medium">
                    {group.label}
                  </th>
                ))}
                <th className="min-w-16 px-2 py-1 text-right font-medium">Tổng</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="h-9 border-t border-[color:var(--ds-border-subtle)]">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 max-w-44 truncate bg-[color:var(--ds-surface-card)] px-2 py-1 text-left font-normal text-[color:var(--ds-text-primary)]"
                    title={row.team ? `${row.name} · ${row.team}` : row.name}
                  >
                    {row.name}
                  </th>
                  {groups.map((group) => {
                    const cell = row.cells[group.key];
                    const tint = cellTint(cell?.points, maxAbs);
                    return (
                      <td
                        key={group.key}
                        className="px-2 py-1 text-right tabular-nums text-[color:var(--ds-text-primary)]"
                        style={tint ? { background: tint } : undefined}
                        title={cell ? `${cell.count} phiếu` : undefined}
                      >
                        {cell
                          ? `${cell.points > 0 ? "+" : cell.points < 0 ? "−" : ""}${formatDecimal(Math.abs(cell.points))}`
                          : ""}
                      </td>
                    );
                  })}
                  <td
                    className={`px-2 py-1 text-right font-medium tabular-nums ${
                      row.total > 0
                        ? "text-[color:var(--ds-success-text)]"
                        : row.total < 0
                          ? "text-[color:var(--ds-destructive)]"
                          : "text-[color:var(--ds-text-muted)]"
                    }`}
                  >
                    {row.total > 0 ? "+" : row.total < 0 ? "−" : ""}
                    {formatDecimal(Math.abs(row.total))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default StaffGroupMatrix;
