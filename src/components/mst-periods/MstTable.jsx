import React from "react";

import { cn } from "@/lib/utils";
import { MST_PERIODS_COPY, fillCopyTemplate } from "./mstPeriodsCopy.js";
import { isServiceOnlyMst, stateLabel, stateTone } from "./model/periodDisplay.js";
import { ECUS_MACHINES_COPY } from "@/components/ecus-machines/ecusMachinesCopy.js";

const copy = MST_PERIODS_COPY;

// Bảng một hàng mỗi MST (R7.1). Hàng là nút mở panel (Enter/Space) qua param mst=;
// checkbox/action con tự xử lý keyboard/click nên keydown của chúng không được nổi thành mở panel.

const TONE_CLASSES = {
  success: "bg-ds-success-soft text-ds-success-text border-ds-success/30",
  warning: "bg-ds-warning-soft text-ds-warning-text border-ds-warning/40",
  destructive: "bg-ds-destructive-soft text-ds-destructive border-ds-destructive/30",
  neutral: "bg-ds-surface-muted text-ds-text-secondary border-ds-border-subtle",
};

const displayDate = (isoDate) => (isoDate ? String(isoDate).slice(0, 10).split("-").reverse().join("/") : "");

const periodForDisplay = (item) => item?.current ?? item?.latest ?? null;

const EMPTY_MARK = copy.panel.periodLines.empty;

function PersonCell({ value }) {
  if (!value) {
    return <span className="text-ds-text-muted">{EMPTY_MARK}</span>;
  }
  return <span>{value}</span>;
}

function StateBadge({ item }) {
  const tone = stateTone(item.state);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASSES[tone] ?? TONE_CLASSES.neutral,
      )}
    >
      {stateLabel(item)}
    </span>
  );
}

function MstTableRow({
  item,
  onOpenMst,
  registerRow,
  canEdit = true,
  selected = false,
  onToggleRow,
  onAssignMst,
  onHandoverMst,
  split = false,
}) {
  const period = periodForDisplay(item);
  const declarations = item.declarations ?? { total: 0, unassigned: 0 };
  const agencyNames = (item.payerNames ?? item.agency?.agents ?? []).join(", ");
  const hasPerson = Boolean(period?.person_import || period?.person_export);
  const serviceOnly = isServiceOnlyMst(item);

  const open = () => onOpenMst?.(item.mst);
  const handleKeyDown = (event) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  };

  return (
    <tr
      ref={(node) => registerRow?.(item.mst, node)}
      tabIndex={0}
      onClick={open}
      onKeyDown={handleKeyDown}
      className={cn(
        "cursor-pointer transition-colors duration-(--ds-duration-fast)",
        "hover:bg-ds-surface-muted/60",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ds-accent-ring",
      )}
    >
      {canEdit ? (
        <td className="h-10 w-8 border-b border-ds-border-subtle px-2 whitespace-nowrap">
          <input
            type="checkbox"
            aria-label={fillCopyTemplate(copy.selection.row, { mst: item.mst })}
            checked={!serviceOnly && selected}
            disabled={serviceOnly}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => onToggleRow?.(item.mst, event.target.checked)}
            className="size-4 accent-ds-accent"
          />
        </td>
      ) : null}
      <td className="h-10 border-b border-ds-border-subtle px-2.5 whitespace-nowrap">{item.mst}</td>
      <td className="h-10 max-w-64 truncate border-b border-ds-border-subtle px-2.5" title={item.company ?? ""}>
        {item.shortName && item.shortName !== item.company && <strong className="mr-2">{item.shortName}</strong>}
        {item.company ?? <span className="text-ds-text-muted">{EMPTY_MARK}</span>}
      </td>
      <td className="h-10 border-b border-ds-border-subtle px-2.5 whitespace-nowrap">
        <PersonCell value={period?.person_import} />
      </td>
      <td className="h-10 border-b border-ds-border-subtle px-2.5 whitespace-nowrap">
        <PersonCell value={period?.person_export} />
      </td>
      <td className="h-10 border-b border-ds-border-subtle px-2.5 whitespace-nowrap">
        <PersonCell value={period?.team} />
      </td>
      <td className="h-10 border-b border-ds-border-subtle px-2.5 whitespace-nowrap">
        <StateBadge item={item} />
        {split ? (
          <span className="ml-1 inline-flex items-center rounded-full border border-ds-border-subtle bg-ds-surface-muted px-2 py-0.5 text-xs font-medium whitespace-nowrap text-ds-text-secondary">
            {ECUS_MACHINES_COPY.mstPanel.badge}
          </span>
        ) : null}
      </td>
      <td className="h-10 border-b border-ds-border-subtle px-2.5 whitespace-nowrap tabular-nums">
        {!period ? EMPTY_MARK : period.effective_from ? (
          displayDate(period.effective_from)
        ) : (
          <span className="text-ds-text-muted">{copy.panel.range.fromStart}</span>
        )}
      </td>
      <td className="h-10 border-b border-ds-border-subtle px-2.5 text-right whitespace-nowrap tabular-nums">
        {(Number(item.periodCount) || 0).toLocaleString("vi-VN")}
      </td>
      <td className="h-10 border-b border-ds-border-subtle px-2.5 text-right whitespace-nowrap tabular-nums">
        {(Number(declarations.total) || 0).toLocaleString("vi-VN")}
        {declarations.unassigned > 0 ? (
          <span className="ml-1.5 text-xs text-ds-warning-text">
            {fillCopyTemplate(copy.declarationsCell.unassigned, { n: declarations.unassigned })}
          </span>
        ) : null}
      </td>
      <td className="h-10 max-w-52 truncate border-b border-ds-border-subtle px-2.5" title={agencyNames || copy.agency.empty}>
        {agencyNames ? (
          agencyNames
        ) : (
          <span className="text-ds-text-muted">{copy.agency.empty}</span>
        )}
      </td>
      {canEdit ? (
        <td className="h-10 border-b border-ds-border-subtle px-2.5 whitespace-nowrap">
          <button
            type="button"
            className="text-sm font-medium text-ds-text-secondary hover:text-ds-text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring"
            onClick={(event) => {
              event.stopPropagation();
              if (serviceOnly) open();
              else if (hasPerson) onHandoverMst?.(item);
              else onAssignMst?.(item);
            }}
          >
            {serviceOnly ? copy.rowActions.profile : hasPerson ? copy.rowActions.handover : copy.rowActions.assign}
          </button>
        </td>
      ) : null}
    </tr>
  );
}

export default function MstTable({
  rows,
  onOpenMst,
  registerRow,
  canEdit = true,
  selectedMsts = [],
  onToggleRow,
  onToggleAll,
  onAssignMst,
  onHandoverMst,
  splitMsts = [],
}) {
  const columns = copy.columns;
  const splitSet = new Set(splitMsts);
  const selectedSet = new Set(selectedMsts);
  const selectable = rows.filter((item) => !isServiceOnlyMst(item));
  const allSelected = selectable.length > 0 && selectable.every((item) => selectedSet.has(item.mst));
  return (
    <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-ds-surface-muted">
          <tr>
            {canEdit ? (
              <th className="w-8 border-b border-ds-border-subtle px-2 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">
                <input
                  type="checkbox"
                  aria-label={copy.selection.all}
                  checked={allSelected}
                  disabled={!selectable.length}
                  onChange={(event) => onToggleAll?.(selectable.map((item) => item.mst), event.target.checked)}
                  className="size-4 accent-ds-accent"
                />
              </th>
            ) : null}
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.mst}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.company}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.personImport}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.personExport}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.team}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.state}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.effectiveFrom}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-right font-medium text-ds-text-secondary whitespace-nowrap">{columns.period}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-right font-medium text-ds-text-secondary whitespace-nowrap">{columns.declarations}</th>
            <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.agency}</th>
            {canEdit ? (
              <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">{columns.actions}</th>
            ) : null}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0">
          {rows.map((item) => (
            <MstTableRow
              key={item.mst}
              item={item}
              onOpenMst={onOpenMst}
              registerRow={registerRow}
              canEdit={canEdit}
              selected={selectedSet.has(item.mst)}
              onToggleRow={onToggleRow}
              onAssignMst={onAssignMst}
              onHandoverMst={onHandoverMst}
              split={splitSet.has(item.mst)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
