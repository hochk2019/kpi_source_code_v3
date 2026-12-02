import React, { useState } from "react";

import RuleChangesDialog from "@/components/rules-editor/RuleChangesDialog.jsx";
import { diffRuleSets } from "@/components/rules-editor/model/ruleDiff.js";

function getHistoryRow(entry, index) {
  const rowId = entry.id || entry.snapshot?.id || `${entry.updatedAt || ""}-${index}`;
  const basePoints = Number(entry.snapshot?.points?.base);
  const baseLabel = Number.isFinite(basePoints) ? basePoints.toFixed(1) : "—";
  const versionValue = Number.isFinite(Number(entry.snapshot?.version))
    ? Number(entry.snapshot.version)
    : Number.isFinite(Number(entry.version))
      ? Number(entry.version)
      : null;

  return {
    rowId,
    baseLabel,
    versionLabel: versionValue !== null ? versionValue : "—",
  };
}

export default function RulesHistoryPanel({
  entries = [],
  loading = false,
  error = "",
  collapsed = true,
  expandedId = null,
  isReadOnly = false,
  restoringId = "",
  onToggleCollapsed,
  onRefresh,
  onToggleExpanded,
  onRestoreEntry,
  formatTimestamp,
}) {
  // Bản đang so sánh với bản trước nó (chỉ số trong danh sách); null = đóng.
  const [compareIndex, setCompareIndex] = useState(null);

  const compareChanges =
    compareIndex !== null && entries[compareIndex] && entries[compareIndex + 1]
      ? diffRuleSets(entries[compareIndex + 1].snapshot, entries[compareIndex].snapshot)
      : null;

  return (
    <div className="space-y-2 rounded-md border border-ds-border-subtle bg-ds-surface-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ds-text-primary">Lịch sử cập nhật điểm KPI</h3>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="rounded-md border border-ds-border-subtle px-3 py-1 text-xs font-medium text-ds-text-secondary hover:bg-ds-surface-muted"
          >
            {collapsed ? "Mở rộng" : "Thu gọn"}
          </button>
          {error && !loading ? <span className="text-xs text-ds-destructive">{error}</span> : null}
          {loading ? <span className="text-xs text-ds-text-muted">Đang tải…</span> : null}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-md border border-ds-border-subtle px-3 py-1 text-xs font-medium text-ds-text-secondary hover:bg-ds-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Đang tải…" : "Làm mới"}
          </button>
        </div>
      </div>
      {collapsed ? (
        <p className="text-xs text-ds-text-muted">Đã thu gọn lịch sử. Nhấn “Mở rộng” để xem chi tiết.</p>
      ) : entries.length === 0 ? (
        <p className="text-xs text-ds-text-muted">Chưa có ghi nhận lịch sử nào.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-ds-text-secondary">
                <th className="px-2 py-2">Cập nhật</th>
                <th className="px-2 py-2">Áp dụng từ</th>
                <th className="px-2 py-2">Tên bộ quy tắc</th>
                <th className="px-2 py-2 text-right">Phiên bản</th>
                <th className="px-2 py-2 text-right">Điểm cơ bản</th>
                <th className="px-2 py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => {
                const { rowId, baseLabel, versionLabel } = getHistoryRow(entry, index);
                const isExpanded = expandedId === rowId;

                return (
                  <React.Fragment key={rowId}>
                    <tr className="border-t border-ds-border-subtle">
                      <td className="px-2 py-2 text-xs text-ds-text-secondary">{formatTimestamp(entry.updatedAt)}</td>
                      <td className="px-2 py-2 text-xs text-ds-text-secondary">{entry.applyFrom || "Áp dụng ngay"}</td>
                      <td className="px-2 py-2 text-sm text-ds-text-primary">{entry.name || entry.snapshot?.name || rowId}</td>
                      <td className="px-2 py-2 text-right text-sm text-ds-text-primary">{versionLabel}</td>
                      <td className="px-2 py-2 text-right text-sm font-medium text-ds-text-primary">{baseLabel}</td>
                      <td className="px-2 py-2 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onToggleExpanded(isExpanded ? null : rowId)}
                            className="text-xs font-medium text-ds-accent hover:underline"
                          >
                            {isExpanded ? "Thu gọn" : "Xem"}
                          </button>
                          {/* Bản cũ nhất (cuối danh sách) không có bản trước để so. */}
                          {index < entries.length - 1 ? (
                            <button
                              type="button"
                              onClick={() => setCompareIndex(index)}
                              className="text-xs font-medium text-ds-accent hover:underline"
                            >
                              So với bản trước
                            </button>
                          ) : null}
                          {!isReadOnly ? (
                            <button
                              type="button"
                              onClick={() => onRestoreEntry(entry)}
                              disabled={restoringId === rowId}
                              className="text-xs font-medium text-ds-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {restoringId === rowId ? "Đang khôi phục…" : "Khôi phục"}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    {isExpanded ? (
                      <tr>
                        <td colSpan={6} className="px-2 pb-4 pt-1">
                          <div className="rounded-md bg-ds-surface-muted p-3 text-xs text-ds-text-primary">
                            <div className="mb-2 font-semibold">Chi tiết điểm & cấu hình</div>
                            <pre className="max-h-52 overflow-auto whitespace-pre-wrap text-xs">
                              {JSON.stringify(entry.snapshot?.points, null, 2)}
                            </pre>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {compareChanges !== null ? (
        <RuleChangesDialog
          open
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setCompareIndex(null);
          }}
          changes={compareChanges}
          title="So với bản trước"
        />
      ) : null}
    </div>
  );
}