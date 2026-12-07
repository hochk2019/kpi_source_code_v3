import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAppDialog } from "@/hooks/useAppDialog";
import { getTeamRoster, subscribeTeamRoster } from "@/lib/store.js";
import { cn } from "@/lib/utils";
import { toast } from "@/shared/toast";
import { createEcusMachinesApi } from "./ecusMachinesApi.js";
import { ECUS_MACHINES_COPY, fillMachinesCopy } from "./ecusMachinesCopy.js";
import MachineOwnerDialog from "./MachineOwnerDialog.jsx";
import MachinesTable from "./MachinesTable.jsx";
import RefetchDialog from "./RefetchDialog.jsx";
import { countMachines, displayDate, filterMachines, sortMachines, suggestedExternalNames } from "./model/machineModel.js";
import useMachines from "./useMachines.js";

const copy = ECUS_MACHINES_COPY;
const KIND_FILTERS = ["", "pending", "staff", "shared", "external"];
const errorText = (error) => error?.message || String(error || "");

// Bộ lọc của tab sống trong URL (machineKind, machineQ) để tải lại hay gửi link vẫn mở đúng chỗ.
function readFilters() {
  const params = new URLSearchParams(window.location.search);
  const kind = params.get("machineKind") ?? "";
  return { kind: KIND_FILTERS.includes(kind) ? kind : "", q: params.get("machineQ") ?? "" };
}

function writeFilters({ kind, q }) {
  const { pathname, search, hash } = window.location;
  const params = new URLSearchParams(search);
  if (kind) params.set("machineKind", kind);
  else params.delete("machineKind");
  if (q) params.set("machineQ", q);
  else params.delete("machineQ");
  const query = params.toString();
  window.history.replaceState(window.history.state, "", `${pathname}${query ? `?${query}` : ""}${hash}`);
}

function OwnerHistoryDialog({ machine, onClose }) {
  const owners = machine?.owners ?? [];
  return (
    <Dialog open={Boolean(machine)} onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <DialogContent className="border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">{fillMachinesCopy(copy.history.title, { pc: machine?.pcName ?? "" })}</DialogTitle>
        </DialogHeader>
        {owners.length === 0 ? (
          <p className="text-sm text-ds-text-secondary">{copy.history.empty}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {owners.map((owner) => (
              <li key={owner.id ?? `${owner.staffName}-${owner.effectiveFrom}`} className="flex justify-between gap-4">
                <span>{owner.staffName}</span>
                <span className="tabular-nums text-ds-text-secondary">
                  {fillMachinesCopy(copy.history.range, {
                    from: owner.effectiveFrom ? displayDate(owner.effectiveFrom) : copy.owner.fromStart,
                    to: owner.effectiveTo ? displayDate(owner.effectiveTo) : copy.history.open,
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onClose?.()}>
            {copy.history.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Tab "Máy tính" của "Gán MST và Đại lý" (design 6.1). Người không có quyền Gán MST và khách chỉ xem. */
export default function MachinesTab({ canEdit = false, canRefetch = false, api: apiProp = null }) {
  const api = useMemo(() => apiProp ?? createEcusMachinesApi(), [apiProp]);
  const appDialog = useAppDialog();
  const { machines, status, error, reload, replaceMachine } = useMachines(api);
  const [filters, setFilters] = useState(readFilters);
  const [roster, setRoster] = useState(() => getTeamRoster());
  const [dialog, setDialog] = useState(null);
  const [historyMachine, setHistoryMachine] = useState(null);
  const [marking, setMarking] = useState(false);
  const [refetchOpen, setRefetchOpen] = useState(false);

  useEffect(() => subscribeTeamRoster((next) => setRoster(next)), []);

  const updateFilters = useCallback((patch) => {
    setFilters((current) => {
      const next = { ...current, ...patch };
      writeFilters(next);
      return next;
    });
  }, []);

  const counts = useMemo(() => countMachines(machines), [machines]);
  const visible = useMemo(() => sortMachines(filterMachines(machines, filters)), [machines, filters]);
  const suggestedExternal = useMemo(() => suggestedExternalNames(machines), [machines]);

  const saveOwners = useCallback(
    async (machine, owners) => {
      const saved = await api.updateMachine(machine.pcName, { kind: "staff", note: machine.note ?? "", owners });
      if (saved) replaceMachine(saved);
      setDialog(null);
      toast.success(fillMachinesCopy(copy.dialog.saved, { pc: machine.pcName }), { prefix: false });
    },
    [api, replaceMachine],
  );

  const changeKind = useCallback(
    async (machine, kind) => {
      if ((machine.owners ?? []).length > 0) {
        const confirmed = await appDialog.confirm(fillMachinesCopy(copy.confirmDropOwners, { pc: machine.pcName }), {
          confirmLabel: copy.confirmDropOwnersAction,
          cancelLabel: copy.dialog.cancel,
        });
        if (!confirmed) return;
      }
      try {
        const saved = await api.updateMachine(machine.pcName, { kind, note: machine.note ?? "", owners: [] });
        if (saved) replaceMachine(saved);
        toast.success(fillMachinesCopy(copy.kindSaved, { pc: machine.pcName }), { prefix: false });
      } catch (err) {
        toast.error(errorText(err), { prefix: false });
      }
    },
    [api, appDialog, replaceMachine],
  );

  const handleAction = useCallback(
    (action, machine) => {
      if (action === "assign") setDialog({ machine, mode: "assign", initialStaff: machine.suggestion?.staffName ?? "" });
      else if (action === "change") setDialog({ machine, mode: "change", initialStaff: "" });
      else if (action === "history") setHistoryMachine(machine);
      else void changeKind(machine, action);
    },
    [changeKind],
  );

  const markSuggestedExternal = async () => {
    setMarking(true);
    try {
      const updated = await api.markExternal(suggestedExternal);
      toast.success(fillMachinesCopy(copy.markSuggestedExternalDone, { n: updated }), { prefix: false });
      await reload();
    } catch (err) {
      toast.error(errorText(err), { prefix: false });
    } finally {
      setMarking(false);
    }
  };

  const filterCount = (kind) => (kind ? counts[kind] : counts.total);

  return (
    <div className="flex flex-col gap-2" data-testid="machines-tab">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ds-text-secondary tabular-nums" data-testid="machines-counts">
          {fillMachinesCopy(copy.counts, counts)}
        </p>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">{copy.search.label}</span>
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ds-text-muted" />
          <Input
            type="search"
            name="machineQ"
            autoComplete="off"
            value={filters.q}
            placeholder={copy.search.placeholder}
            onChange={(event) => updateFilters({ q: event.target.value })}
            className="h-9 pl-8"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label={copy.filters.groupLabel}>
          {KIND_FILTERS.map((kind) => {
            const active = filters.kind === kind;
            const label = kind ? copy.filters[kind] : copy.filters.all;
            const n = filterCount(kind);
            return (
              <button
                key={kind || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => updateFilters({ kind })}
                className={cn(
                  "h-8 pointer-coarse:h-11 rounded-md border px-3 text-sm transition-[color,background-color,transform] duration-(--ds-duration-press) active:scale-[0.97]",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring",
                  active
                    ? "border-ds-accent bg-ds-accent-soft font-medium text-ds-accent"
                    : "border-ds-border-subtle text-ds-text-secondary hover:text-ds-text-primary",
                )}
              >
                {label}
                {kind === "pending" && n > 0 ? <span className="ml-1 tabular-nums">{n.toLocaleString("vi-VN")}</span> : null}
              </button>
            );
          })}
        </div>
        <span className="flex flex-wrap items-center gap-2">
        {canRefetch ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setRefetchOpen(true)}>
            {copy.refetch.menu}
          </Button>
        ) : null}
        {canEdit && suggestedExternal.length > 0 ? (
          <Button type="button" variant="outline" size="sm" disabled={marking} onClick={() => void markSuggestedExternal()}>
            {fillMachinesCopy(copy.markSuggestedExternal, { n: suggestedExternal.length })}
          </Button>
        ) : null}
        </span>
      </div>

      {status === "loading" ? <p className="py-6 text-sm text-ds-text-secondary">{copy.loading}</p> : null}
      {status === "error" ? (
        <div className="flex items-center gap-3 py-4 text-sm text-ds-destructive" role="alert">
          {fillMachinesCopy(copy.loadError, { message: error })}
          <Button type="button" variant="outline" size="sm" onClick={() => void reload()}>
            {copy.retry}
          </Button>
        </div>
      ) : null}
      {status === "ready" || status === "refreshing" ? (
        visible.length === 0 ? (
          <p className="py-6 text-sm text-ds-text-secondary">{machines.length === 0 ? copy.empty : copy.emptyFiltered}</p>
        ) : (
          <MachinesTable
            machines={visible}
            canEdit={canEdit}
            onAssignSuggestion={(machine) => handleAction("assign", machine)}
            onAction={handleAction}
          />
        )
      ) : null}

      <MachineOwnerDialog
        open={Boolean(dialog)}
        machine={dialog?.machine ?? null}
        mode={dialog?.mode ?? "assign"}
        initialStaff={dialog?.initialStaff ?? ""}
        roster={roster}
        onClose={() => setDialog(null)}
        onSubmit={(owners) => saveOwners(dialog.machine, owners)}
      />
      <OwnerHistoryDialog machine={historyMachine} onClose={() => setHistoryMachine(null)} />
      <RefetchDialog open={refetchOpen} api={api} onClose={() => setRefetchOpen(false)} onFinished={() => void reload()} />
    </div>
  );
}
