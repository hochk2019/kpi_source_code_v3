import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { createTeamRosterApi } from "../../team-roster/teamRosterApi.js";
import { createHqAgencyCatalogApi } from "@/lib/hqAgencyCatalogApi.js";
import { ASSIGN, fillCopy } from "../declarationsCopy.js";

// Dialog gán hàng loạt (design 7.6): một component hai mode — "staff" chọn nhân viên kèm
// chú thích tổ theo ngày tờ khai, "agency" chọn đại lý. Giá trị rỗng nghĩa là "Bỏ gán".
// Dialog chỉ chọn giá trị; việc gọi POST /bulk và câu kết quả là của thanh bulk (onSubmit
// nhận value, ném lỗi ngược để hiện role="alert" và giữ dialog mở — mẫu ConfirmDeleteDialog).

export default function AssignDialog({ open = false, mode = "staff", count = 0, onClose = () => {}, onSubmit = async () => {} }) {
  const [value, setValue] = useState("");
  const [options, setOptions] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isStaff = mode === "staff";
  const title = fillCopy(isStaff ? ASSIGN.title : ASSIGN.titleAgency, { n: count });
  const label = isStaff ? ASSIGN.staffLabel : ASSIGN.agencyLabel;

  useEffect(() => {
    if (!open) return;
    setValue("");
    setError("");
    setBusy(false);
    let cancelled = false;
    const load = async () => {
      try {
        if (isStaff) {
          const payload = await createTeamRosterApi().getOverview();
          if (cancelled) return;
          const staff = (Array.isArray(payload?.staff) ? payload.staff : [])
            .filter((person) => person && person.name && person.active !== false)
            .map((person) => person.name);
          setOptions(staff);
        } else {
          const payload = await createHqAgencyCatalogApi().list();
          if (cancelled) return;
          const agencies = (Array.isArray(payload?.items) ? payload.items : [])
            .map((item) => item.name ?? item.agency ?? "")
            .filter(Boolean);
          setOptions(agencies);
        }
      } catch {
        if (!cancelled) setOptions([]);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [open, isStaff]);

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
            {label}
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
        {isStaff ? <p className="text-xs text-ds-text-muted">{ASSIGN.teamNote}</p> : null}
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
