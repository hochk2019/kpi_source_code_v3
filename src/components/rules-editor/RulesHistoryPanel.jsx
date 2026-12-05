import React, { useMemo, useState } from "react";

import RuleChangesTable from "@/components/rules-editor/RuleChangesTable.jsx";
import { buildHistoryRows, historyActionLabel } from "@/components/rules-editor/model/ruleHistory.js";
import { buildTimelineRows } from "@/components/rules-editor/model/ruleTimelineRows.js";
import { RULE_HISTORY_PANEL, RULE_TIMELINE_SECTION } from "@/components/rules-editor/rulesEditorCopy.js";
import { loadRuleTimeline } from "@/lib/rules.js";

// Tab Lich su phien ban (design 7.6 cua spec kpi-reconcile-and-rules): moi ban ghi hien
// thoi diem, bo quy tac, phien ban, nguoi luu, thao tac va so thay doi so voi ban truoc
// CUNG bo. Bo loc mac dinh la bo dang mo; "Tat ca" hien moi bo. "Xem thay doi" mo rong
// ngay trong bang — khong con hop thoai so sanh rieng.
export default function RulesHistoryPanel({
  entries = [],
  loading = false,
  error = "",
  isReadOnly = false,
  restoringId = "",
  ruleSets = [],
  activeRuleId = "",
  onRefresh,
  onRestoreEntry,
  formatTimestamp,
}) {
  // null = chua cham vao bo loc, di theo bo dang mo.
  const [filterChoice, setFilterChoice] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const effectiveFilter = filterChoice ?? activeRuleId ?? "";
  const rows = useMemo(
    () => buildHistoryRows(entries, { ruleId: effectiveFilter === "" ? null : effectiveFilter }),
    [entries, effectiveFilter],
  );

  // Muc "Lich ap dung" (design 6.5): tinh lai moi lan render (du lieu rat nho) de luon tuoi
  // sau ca lenh khoi phuc ngay trong tab nay; an khi lich rong.
  const timelineRows = buildTimelineRows(loadRuleTimeline());

  return (
    <div className="space-y-2 rounded-md border border-ds-border-subtle bg-ds-surface-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-ds-text-primary">{RULE_HISTORY_PANEL.title}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={RULE_HISTORY_PANEL.filterAria}
            value={effectiveFilter}
            onChange={(event) => {
              setFilterChoice(event.target.value);
              setExpandedId(null);
            }}
            className="rounded-md border border-ds-border-subtle bg-ds-surface-card px-2 py-1 text-xs text-ds-text-primary"
          >
            <option value="">{RULE_HISTORY_PANEL.filterAll}</option>
            {ruleSets.map((ruleSet) => (
              <option key={ruleSet.id} value={ruleSet.id}>
                {ruleSet.name}
              </option>
            ))}
          </select>
          {error && !loading ? <span className="text-xs text-ds-destructive">{error}</span> : null}
          {loading ? <span className="text-xs text-ds-text-muted">{RULE_HISTORY_PANEL.loading}</span> : null}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-md border border-ds-border-subtle px-3 py-1 text-xs font-medium text-ds-text-secondary hover:bg-ds-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
          >
            {RULE_HISTORY_PANEL.refresh}
          </button>
        </div>
      </div>
      {timelineRows.length > 0 ? (
        <div className="rounded-md border border-ds-border-subtle bg-ds-surface-muted p-3">
          <h4 className="text-sm font-semibold text-ds-text-primary">{RULE_TIMELINE_SECTION.title}</h4>
          <ul className="mt-2 space-y-2">
            {timelineRows.map((row) => (
              <li key={row.id} className="border-t border-ds-border-subtle pt-2 first:border-t-0 first:pt-0">
                <p className="text-sm font-medium text-ds-text-primary">{row.periodLabel}</p>
                <p className="text-xs text-ds-text-secondary">{row.ruleLabel}</p>
                <p className="text-xs text-ds-text-muted">
                  {row.actor} · {formatTimestamp(row.savedAt)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {rows.length === 0 ? (
        <p className="text-xs text-ds-text-muted">{RULE_HISTORY_PANEL.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-ds-text-secondary">
                <th className="px-2 py-2">{RULE_HISTORY_PANEL.colTime}</th>
                <th className="px-2 py-2">{RULE_HISTORY_PANEL.colRuleSet}</th>
                <th className="px-2 py-2 text-right">{RULE_HISTORY_PANEL.colVersion}</th>
                <th className="px-2 py-2">{RULE_HISTORY_PANEL.colActor}</th>
                <th className="px-2 py-2">{RULE_HISTORY_PANEL.colAction}</th>
                <th className="px-2 py-2">{RULE_HISTORY_PANEL.colChanges}</th>
                <th className="px-2 py-2 text-right"><span className="sr-only">Hành động</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ entry, changes }, index) => {
                const rowId = entry.id || `${entry.updatedAt || ""}-${index}`;
                const isExpanded = expandedId === rowId;
                const versionValue = Number.isFinite(Number(entry.version))
                  ? Number(entry.version)
                  : Number.isFinite(Number(entry.snapshot?.version))
                    ? Number(entry.snapshot.version)
                    : null;
                const changesLabel =
                  changes === null
                    ? RULE_HISTORY_PANEL.firstVersion
                    : changes.length === 0
                      ? RULE_HISTORY_PANEL.noChanges
                      : RULE_HISTORY_PANEL.changesCount(changes.length);
                const hasChanges = changes !== null && changes.length > 0;

                return (
                  <React.Fragment key={rowId}>
                    <tr className="border-t border-ds-border-subtle transition-colors duration-(--ds-duration-fast) hover:bg-ds-surface-muted/60">
                      <td className="px-2 py-2 text-xs text-ds-text-secondary">{formatTimestamp(entry.updatedAt)}</td>
                      <td className="px-2 py-2 text-sm text-ds-text-primary">{entry.name || entry.snapshot?.name || "—"}</td>
                      <td className="px-2 py-2 text-right text-sm text-ds-text-primary">{versionValue !== null ? versionValue : "—"}</td>
                      <td className="px-2 py-2 text-sm text-ds-text-primary">{entry.actor || "—"}</td>
                      <td className="px-2 py-2 text-sm text-ds-text-primary">{historyActionLabel(entry.action)}</td>
                      <td className="px-2 py-2 text-sm text-ds-text-primary">{changesLabel}</td>
                      <td className="px-2 py-2 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {hasChanges ? (
                            <button
                              type="button"
                              onClick={() => setExpandedId(isExpanded ? null : rowId)}
                              className="text-xs font-medium text-ds-accent hover:underline"
                            >
                              {isExpanded ? RULE_HISTORY_PANEL.hideChanges : RULE_HISTORY_PANEL.viewChanges}
                            </button>
                          ) : null}
                          {!isReadOnly ? (
                            <button
                              type="button"
                              onClick={() => onRestoreEntry(entry)}
                              disabled={restoringId === rowId}
                              className="text-xs font-medium text-ds-accent hover:underline disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {restoringId === rowId ? RULE_HISTORY_PANEL.restoring : RULE_HISTORY_PANEL.restore}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    {isExpanded && hasChanges ? (
                      <tr>
                        <td colSpan={7} className="px-2 pb-4 pt-1">
                          <div className="rounded-md bg-ds-surface-muted p-3">
                            <RuleChangesTable changes={changes} />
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
    </div>
  );
}
