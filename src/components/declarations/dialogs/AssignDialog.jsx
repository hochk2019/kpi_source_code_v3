import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { createTeamRosterApi } from "../../team-roster/teamRosterApi.js";
import { ASSIGN, fillCopy } from "../declarationsCopy.js";
import { rosterRefs } from "../model/rosterRefs.js";

export default function AssignDialog({ open = false, count = 0, onClose = () => {}, onSubmit = async () => {} }) {
  const [value, setValue] = useState("");
  const [options, setOptions] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const title = fillCopy(ASSIGN.title, { n: count });

  useEffect(() => {
    if (!open) return;
    setValue("");
    setError("");
    setBusy(false);
    let cancelled = false;
    const load = async () => {
      try {
        const payload = await createTeamRosterApi().getOverview();
        if (!cancelled) setOptions(rosterRefs(payload).staffNames);
      } catch {
        if (!cancelled) setOptions([]);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await onSubmit(value);
      onClose();
    } catch (err) {
      setError(err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : null)}>
      <DialogContent className="max-w-md" aria-label={title}>
        <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
        <div className="flex flex-col gap-1">
          <label htmlFor="decl-assign-value" className="text-sm font-medium text-ds-text-primary">
            {ASSIGN.staffLabel}
          </label>
          <select
            id="decl-assign-value"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 py-2 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          >
            <option value="">{ASSIGN.unassign}</option>
            {options.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-ds-text-muted">{ASSIGN.teamNote}</p>
        {error ? (
          <p role="alert" className="text-sm text-ds-destructive-text">
            {error}
          </p>
        ) : null}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {ASSIGN.cancel}
          </Button>
          <Button type="button" onClick={submit} disabled={busy}>
            {fillCopy(ASSIGN.confirm, { n: count })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
