import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { StatStrip } from "@/components/reporting/shared/StatStrip.jsx";
import { toast } from "@/shared/toast";
import { ECUS_MACHINES_COPY, fillMachinesCopy } from "./ecusMachinesCopy.js";
import { displayDate } from "./model/machineModel.js";
import { gapFixable, groupTriage, ownersAfterGapFix } from "./model/machineTriageModel.js";

const copy = ECUS_MACHINES_COPY.triage;
const intFormat = new Intl.NumberFormat("vi-VN");
const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring";
const LINK = `whitespace-nowrap rounded text-[13px] text-ds-accent underline-offset-2 hover:underline disabled:opacity-50 ${FOCUS_RING}`;
const SECTION = "min-w-0 rounded-[var(--ds-radius-lg,10px)] border border-ds-border-subtle bg-ds-surface-card px-4 py-3";
const PREVIEW_ROWS = 6;
const errorText = (error) => error?.message || String(error || "");
const fmt = (n) => intFormat.format(Number(n) || 0);

// Khối "Phân loại máy" đầu tab Máy tính (spec agency-machine-triage, hướng A + quy tắc tự phân loại):
// nối người phụ trách cho máy nhân viên, xác nhận cả nhóm máy ngoài, chỉ để lại máy cần người xem.
export default function MachineTriagePanel({ api, canEdit, listMachines, version, onAssign, onShared, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await api.triage());
    } catch (err) {
      setError(errorText(err));
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load, version]);

  const groups = useMemo(() => groupTriage(data?.machines), [data]);
  const gaps = useMemo(() => data?.gaps ?? [], [data]);
  const fixableGaps = gaps.filter(gapFixable);
  const byPc = useMemo(() => new Map((listMachines ?? []).map((machine) => [machine.pcName, machine])), [listMachines]);

  const run = async (work) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      toast.error(errorText(err), { prefix: false });
    } finally {
      setBusy(false);
      await Promise.all([load(), onChanged?.()]);
    }
  };

  const fixGaps = (list) => run(async () => {
    let done = 0;
    for (const gap of list) {
      const machine = byPc.get(gap.pc);
      const owners = ownersAfterGapFix(machine?.owners, gap);
      if (!owners) {
        toast.error(fillMachinesCopy(copy.gapStale, { pc: gap.pc }), { prefix: false });
        continue;
      }
      await api.updateMachine(gap.pc, { kind: "staff", note: machine?.note ?? "", owners });
      done += 1;
    }
    if (done) toast.success(fillMachinesCopy(copy.gapApplied, { n: done }), { prefix: false });
  });

  const markExternal = (list) => run(async () => {
    const updated = await api.markExternalItems(list.map((machine) => ({ pcName: machine.pc, note: machine.proposal?.note ?? "" })));
    toast.success(fillMachinesCopy(copy.markGroupDone, { n: updated }), { prefix: false });
  });

  const toggleAuto = (on) => run(async () => {
    await api.saveTriageSettings(on);
    toast.success(on ? copy.autoOn : copy.autoOff, { prefix: false });
  });

  if (error && !data) {
    return <p className="py-2 text-sm text-ds-destructive" role="alert">{fillMachinesCopy(copy.loadError, { message: error })}</p>;
  }
  if (!data) return <p className="py-2 text-sm text-ds-text-secondary">{copy.loading}</p>;

  const gapDeclarations = gaps.reduce((sum, gap) => sum + (Number(gap.declarations) || 0), 0);
  const stripItems = [
    { key: "pending", label: copy.strip.pending, value: fmt(groups.totals.machines), sub: fillMachinesCopy(copy.strip.pendingSub, { n: fmt(groups.totals.declarations) }) },
    { key: "gaps", label: copy.strip.gaps, value: fmt(gaps.length), sub: fillMachinesCopy(copy.strip.gapsSub, { n: fmt(gapDeclarations) }) },
    { key: "sure", label: copy.strip.sure, value: fmt(groups.totals.sure), sub: fillMachinesCopy(copy.strip.sureSub, { n: fmt(groups.totals.sureDeclarations) }) },
    { key: "review", label: copy.strip.review, value: fmt(groups.totals.review), sub: fillMachinesCopy(copy.strip.reviewSub, { n: groups.totals.empty }) },
  ];

  const nothingLeft = groups.totals.machines === 0 && gaps.length === 0;

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="machine-triage">
      <StatStrip items={stripItems} />
      {nothingLeft ? <p className="text-sm text-ds-text-secondary">{copy.allDone}</p> : null}

      {gaps.length ? (
        <section aria-labelledby="triage-gaps-title" className={SECTION}>
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="triage-gaps-title" className="text-sm font-semibold text-ds-text-primary">{copy.gapsTitle}</h3>
            {canEdit && fixableGaps.length ? (
              <Button type="button" size="sm" disabled={busy} onClick={() => fixGaps(fixableGaps)}>
                {fillMachinesCopy(copy.gapsApplyAll, { n: fixableGaps.length })}
              </Button>
            ) : null}
          </div>
          <p className="mb-2 text-[13px] text-ds-text-secondary">{copy.gapsHint}</p>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[44rem] text-[13px]">
              <thead>
                <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-muted">
                  <th className="py-1.5 pr-2 font-medium">{copy.gapsColumns.pc}</th>
                  <th className="py-1.5 pr-2 font-medium">{copy.gapsColumns.owner}</th>
                  <th className="py-1.5 pr-2 text-right font-medium">{copy.gapsColumns.pending}</th>
                  <th className="py-1.5 pr-2 font-medium">{copy.gapsColumns.range}</th>
                  <th className="py-1.5 pr-2 font-medium">{copy.gapsColumns.top}</th>
                  <th className="py-1.5 pr-2 font-medium">{copy.gapsColumns.fix}</th>
                  {canEdit ? <th className="py-1.5"><span className="sr-only">{copy.apply}</span></th> : null}
                </tr>
              </thead>
              <tbody>
                {gaps.map((gap) => (
                  <tr key={gap.pc} className="border-b border-ds-border-subtle last:border-b-0">
                    <td className="py-1.5 pr-2 font-mono">{gap.pc}</td>
                    <td className="py-1.5 pr-2">
                      {gap.owner} <span className="text-ds-text-muted">{gap.ownerFrom ? fillMachinesCopy(copy.fromDate, { date: displayDate(gap.ownerFrom) }) : ""}</span>
                    </td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{fmt(gap.declarations)}</td>
                    <td className="py-1.5 pr-2 tabular-nums text-ds-text-secondary">{displayDate(gap.firstDate)} – {displayDate(gap.lastDate)}</td>
                    <td className="py-1.5 pr-2">{gap.topName || "—"} <span className="text-ds-text-muted">{gap.topName ? `${gap.topPct}%` : ""}</span></td>
                    <td className={`py-1.5 pr-2 ${gap.fix === "review" ? "text-ds-warning-text" : "text-ds-text-secondary"}`}>
                      {gap.fix === "extend"
                        ? fillMachinesCopy(copy.fixExtend, { owner: gap.owner })
                        : gap.fix === "previous"
                          ? fillMachinesCopy(copy.fixPrevious, { name: gap.topName, to: displayDate(gap.previousTo) })
                          : copy.fixReview}
                    </td>
                    {canEdit ? (
                      <td className="whitespace-nowrap py-1.5 text-right">
                        {gapFixable(gap) ? (
                          <button type="button" className={LINK} disabled={busy} aria-label={fillMachinesCopy(copy.applyLabel, { pc: gap.pc })} onClick={() => fixGaps([gap])}>
                            {copy.apply}
                          </button>
                        ) : byPc.get(gap.pc) ? (
                          <button type="button" className={LINK} onClick={() => onAssign?.(byPc.get(gap.pc), "", "change")}>{copy.openOwners}</button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {["agency", "customer"].map((bucket) =>
        groups[bucket].length ? (
          <MachineGroup key={bucket} bucket={bucket} machines={groups[bucket]}>
            {canEdit ? (
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => markExternal(groups[bucket])}>
                {fillMachinesCopy(copy.markGroup, { n: groups[bucket].length })}
              </Button>
            ) : null}
          </MachineGroup>
        ) : null,
      )}

      {["name", "review"].map((bucket) =>
        groups[bucket].length ? (
          <MachineGroup
            key={bucket}
            bucket={bucket}
            machines={groups[bucket]}
            rowActions={canEdit ? (machine) => (
              <span className="flex flex-wrap justify-end gap-3">
                <button type="button" className={LINK} disabled={busy} aria-label={fillMachinesCopy(copy.actionExternalLabel, { pc: machine.pc })} onClick={() => markExternal([machine])}>
                  {copy.actionExternal}
                </button>
                {byPc.get(machine.pc) ? (
                  <button type="button" className={LINK} onClick={() => onAssign?.(byPc.get(machine.pc), machine.proposal?.staffName ?? "", "assign")}>
                    {machine.proposal?.staffName ? fillMachinesCopy(copy.actionAssign, { name: machine.proposal.staffName }) : copy.actionAssignOther}
                  </button>
                ) : null}
                {byPc.get(machine.pc) ? (
                  <button type="button" className={LINK} disabled={busy} onClick={() => onShared?.(byPc.get(machine.pc))}>{copy.actionShared}</button>
                ) : null}
              </span>
            ) : null}
          />
        ) : null,
      )}

      {groups.empty.length ? <p className="text-[13px] text-ds-text-muted">{fillMachinesCopy(copy.groups.empty, { n: groups.empty.length })}</p> : null}

      <section aria-labelledby="triage-auto-title" className={`${SECTION} flex items-start justify-between gap-4`}>
        <div className="min-w-0">
          <h3 id="triage-auto-title" className="text-sm font-semibold text-ds-text-primary">{copy.autoTitle}</h3>
          <p className="text-[13px] text-ds-text-secondary">{copy.autoHint}</p>
        </div>
        <Switch
          aria-labelledby="triage-auto-title"
          checked={data.settings?.autoExternal !== false}
          disabled={!canEdit || busy}
          onCheckedChange={(on) => toggleAuto(on)}
        />
      </section>
    </div>
  );
}

function MachineGroup({ bucket, machines, children, rowActions }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? machines : machines.slice(0, PREVIEW_ROWS);
  const headingId = `triage-${bucket}-title`;
  return (
    <section aria-labelledby={headingId} className={SECTION}>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={headingId} className="text-sm font-semibold text-ds-text-primary">
          {copy.groups[bucket]} <span className="font-normal tabular-nums text-ds-text-muted">({machines.length})</span>
        </h3>
        {children}
      </div>
      <p className="mb-2 text-[13px] text-ds-text-secondary">{copy.groups[`${bucket}Hint`]}</p>
      <ul className="grid gap-1.5">
        {shown.map((machine) => (
          <li key={machine.pc} className="grid gap-x-3 gap-y-0.5 border-b border-ds-border-subtle pb-1.5 text-[13px] last:border-b-0 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
            <span className="truncate font-mono text-ds-text-primary" title={machine.pc}>{machine.pc}</span>
            <span className="min-w-0 text-ds-text-secondary">
              {machine.proposal?.note ? <span className="text-ds-text-primary">{machine.proposal.note}. </span> : null}
              {fillMachinesCopy(copy.rowEvidence, { n: fmt(machine.declarations), xml: machine.xmlPct, mst: machine.taxCodes })}
              {machine.agency ? `; ${fillMachinesCopy(copy.rowAgency, { pct: machine.agencyPct, label: machine.agency })}` : ""}
              {!machine.proposal?.note && machine.companies?.[0]?.company ? `; ${fillMachinesCopy(copy.rowMainCompany, { company: machine.companies[0].company })}` : ""}
              {machine.staff?.[0]?.name ? `; ${fillMachinesCopy(copy.rowStaff, { name: machine.staff[0].name })}` : ""}
              {machine.nameMatch ? <span className="text-ds-warning-text">; {fillMachinesCopy(copy.nameMatch, { name: machine.nameMatch })}</span> : null}
              {machine.lastDate ? `; ${fillMachinesCopy(copy.rowLast, { date: displayDate(machine.lastDate) })}` : ""}
            </span>
            {rowActions ? <span className="sm:text-right">{rowActions(machine)}</span> : <span />}
          </li>
        ))}
      </ul>
      {machines.length > PREVIEW_ROWS ? (
        <button type="button" className={`${LINK} mt-1.5`} onClick={() => setExpanded((value) => !value)}>
          {expanded ? copy.showLess : fillMachinesCopy(copy.showAll, { n: machines.length })}
        </button>
      ) : null}
    </section>
  );
}
