import React from "react";
import { MoreHorizontal } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ECUS_MACHINES_COPY, fillMachinesCopy } from "./ecusMachinesCopy.js";
import { displayDate, displayTransmitTime, runningOwner } from "./model/machineModel.js";

const copy = ECUS_MACHINES_COPY;

const KIND_TONES = {
  staff: "bg-ds-success-soft text-ds-success-text border-ds-success/30",
  pending: "bg-ds-warning-soft text-ds-warning-text border-ds-warning/40",
  shared: "bg-ds-surface-muted text-ds-text-secondary border-ds-border-subtle",
  external: "bg-ds-surface-muted text-ds-text-secondary border-ds-border-subtle",
};

const CELL = "h-10 border-b border-ds-border-subtle px-2.5 whitespace-nowrap";
const HEAD = "border-b border-ds-border-subtle px-2.5 py-1 font-medium text-ds-text-secondary whitespace-nowrap";
const LINK_BUTTON =
  "text-sm font-medium text-ds-accent hover:underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring";

function KindBadge({ kind }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        KIND_TONES[kind] ?? KIND_TONES.external,
      )}
    >
      {copy.kinds[kind] ?? kind}
    </span>
  );
}

function OwnerCell({ machine, canEdit, onAssignSuggestion }) {
  if (machine.kind === "staff") {
    const running = runningOwner(machine.owners);
    const name = machine.currentOwner || running?.staffName || "";
    if (!name) return <span className="text-ds-text-muted">{copy.owner.none}</span>;
    const since = running?.staffName === name ? running.effectiveFrom : "";
    return (
      <span>
        {name}{" "}
        <span className="text-xs text-ds-text-muted">
          {since ? fillMachinesCopy(copy.owner.fromDate, { date: displayDate(since) }) : copy.owner.fromStart}
        </span>
      </span>
    );
  }
  if (machine.kind === "pending" && machine.suggestion?.kind === "staff" && machine.suggestion.staffName) {
    const name = machine.suggestion.staffName;
    return (
      <span className="inline-flex items-center gap-2">
        <span className="text-ds-text-secondary">{fillMachinesCopy(copy.owner.suggestion, { name })}</span>
        {canEdit ? (
          <button
            type="button"
            className={LINK_BUTTON}
            aria-label={fillMachinesCopy(copy.owner.assignLabel, { pc: machine.pcName, name })}
            onClick={() => onAssignSuggestion?.(machine)}
          >
            {copy.owner.assign}
          </button>
        ) : null}
      </span>
    );
  }
  if (machine.kind === "pending" && machine.suggestion?.kind === "external") {
    return <span className="text-ds-text-secondary">{copy.owner.suggestionExternal}</span>;
  }
  return <span className="text-ds-text-muted">{copy.owner.none}</span>;
}

function RowMenu({ machine, onAction }) {
  const hasRunningOwner = machine.kind === "staff" && Boolean(runningOwner(machine.owners));
  const items = [
    hasRunningOwner ? { key: "change", label: copy.menu.change } : { key: "assign", label: copy.menu.assign },
    machine.kind !== "external" ? { key: "external", label: copy.menu.external } : null,
    machine.kind !== "shared" ? { key: "shared", label: copy.menu.shared } : null,
    machine.kind !== "pending" ? { key: "pending", label: copy.menu.pending } : null,
    { key: "history", label: copy.menu.history },
  ].filter(Boolean);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex size-8 pointer-coarse:size-11 items-center justify-center rounded-md text-ds-text-secondary hover:bg-ds-surface-muted hover:text-ds-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring"
        aria-label={fillMachinesCopy(copy.menu.label, { pc: machine.pcName })}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {items.map((item) => (
          <DropdownMenuItem key={item.key} onSelect={() => onAction?.(item.key, machine)}>
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function MachinesTable({ machines, canEdit = false, onAssignSuggestion, onAction }) {
  return (
    <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-ds-surface-muted">
          <tr>
            <th className={cn(HEAD, "text-left")}>{copy.columns.machine}</th>
            <th className={cn(HEAD, "text-left")}>{copy.columns.kind}</th>
            <th className={cn(HEAD, "text-left")}>{copy.columns.owner}</th>
            <th className={cn(HEAD, "text-right")}>{copy.columns.declarations90}</th>
            <th className={cn(HEAD, "text-left")}>{copy.columns.lastTransmit}</th>
            {canEdit ? <th className={cn(HEAD, "text-left")}>{copy.columns.actions}</th> : null}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0">
          {machines.map((machine) => (
            <tr key={machine.pcName} data-testid={`machine-row-${machine.pcName}`} className="hover:bg-ds-surface-muted/60">
              <td className={cn(CELL, "font-mono text-[13px]")}>{machine.pcName}</td>
              <td className={CELL}>
                <KindBadge kind={machine.kind} />
              </td>
              <td className={CELL}>
                <OwnerCell machine={machine} canEdit={canEdit} onAssignSuggestion={onAssignSuggestion} />
              </td>
              <td className={cn(CELL, "text-right tabular-nums")}>{(Number(machine.declarations90) || 0).toLocaleString("vi-VN")}</td>
              <td className={cn(CELL, "tabular-nums")}>
                {displayTransmitTime(machine.lastTransmitAt) || <span className="text-ds-text-muted">{copy.owner.none}</span>}
              </td>
              {canEdit ? (
                <td className={cn(CELL, "py-0")}>
                  <RowMenu machine={machine} onAction={onAction} />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
