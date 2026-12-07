import React, { useEffect, useId, useState } from "react";

import SharedStaffCombobox from "@/components/shared/StaffCombobox.tsx";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ECUS_MACHINES_COPY, fillMachinesCopy } from "./ecusMachinesCopy.js";
import { assignOwner, changeOwner } from "./model/machineModel.js";

const copy = ECUS_MACHINES_COPY;

const FIELD_LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const STAFF_BUTTON_CLASS =
  "h-9 w-full justify-between border-ds-border-strong bg-ds-surface-card px-3 text-left font-normal text-ds-text-primary hover:bg-ds-surface-muted";

/**
 * Gán hoặc đổi người phụ trách một máy (design 6.1). `mode` "assign": ngày trống = từ đầu;
 * "change": ngày bắt buộc, người đang phụ trách kết thúc ngày hôm trước. `onSubmit(owners)`
 * gọi máy chủ; lỗi hiện câu của máy chủ và giữ dialog mở.
 */
export default function MachineOwnerDialog({ open, machine, mode = "assign", initialStaff = "", roster, onClose, onSubmit }) {
  const fromId = useId();
  const [staffName, setStaffName] = useState(initialStaff);
  const [from, setFrom] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setStaffName(initialStaff);
      setFrom("");
      setError("");
      setSaving(false);
    }
  }, [open, initialStaff, machine?.pcName]);

  const pc = machine?.pcName ?? "";
  const title = fillMachinesCopy(mode === "change" ? copy.dialog.changeTitle : copy.dialog.assignTitle, { pc });

  const handleSave = async (event) => {
    event.preventDefault();
    if (!staffName) {
      setError(copy.dialog.needStaff);
      return;
    }
    let owners;
    try {
      if (mode === "change") {
        if (!from) {
          setError(copy.dialog.needFrom);
          return;
        }
        owners = changeOwner(machine?.owners ?? [], staffName, from);
      } else {
        owners = assignOwner(machine?.owners ?? [], staffName, from);
      }
    } catch (err) {
      setError(err?.message || String(err || ""));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSubmit?.(owners);
    } catch (err) {
      setError(err?.message || String(err || ""));
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !saving) onClose?.(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md">
        <form onSubmit={(event) => void handleSave(event)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
            <DialogDescription className="text-sm text-ds-text-secondary">{copy.dialog.description}</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <span className={FIELD_LABEL_CLASS}>{copy.dialog.staff}</span>
            <SharedStaffCombobox
              value={staffName}
              teams={roster?.teams ?? roster}
              onSelect={(selection) => setStaffName(String(selection?.staffName ?? "").trim())}
              disabled={saving}
              allowCustom={false}
              placeholder={copy.dialog.staffPlaceholder}
              ariaLabel={copy.dialog.staff}
              searchAriaLabel={`${copy.dialog.staff}: tìm nhân viên`}
              buttonClassName={STAFF_BUTTON_CLASS}
              dataTestId="machine-owner-staff"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={fromId} className={FIELD_LABEL_CLASS}>
              {copy.dialog.from}
            </label>
            <Input
              id={fromId}
              name="effectiveFrom"
              type="date"
              value={from}
              required={mode === "change"}
              disabled={saving}
              onChange={(event) => setFrom(event.target.value)}
              className="h-9 w-48"
            />
            <p className="text-xs text-ds-text-muted">
              {mode === "change" ? copy.dialog.fromHintChange : copy.dialog.fromHintAssign}
            </p>
          </div>

          {error ? (
            <div className={ERROR_CLASS} role="alert">
              {error}
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>
              {copy.dialog.cancel}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? copy.dialog.saving : copy.dialog.save}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
