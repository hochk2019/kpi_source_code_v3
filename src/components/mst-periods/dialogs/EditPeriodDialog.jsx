import React, { useState } from "react";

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
import { applyMstChanges } from "@/lib/store.js";
import { toast } from "@/shared/toast";
import { MST_PERIODS_WRITE_SOURCE } from "../model/writeSource.js";
import { buildEditChange } from "../model/periodChanges.js";
import { MST_PERIODS_COPY } from "../mstPeriodsCopy.js";
import { isPeriodServerRefusal } from "./assignSave.js";

const copy = MST_PERIODS_COPY;
const text = (value) => String(value ?? "").trim();
const errorText = (error) => error?.message || String(error || "");
const FIELD_LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const FIELD_WRAP_CLASS = "flex flex-col gap-1.5";
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const STAFF_BUTTON_CLASS =
  "h-9 w-full justify-between border-ds-border-strong bg-ds-surface-card px-3 text-left font-normal text-ds-text-primary hover:bg-ds-surface-muted";

const personSelection = (selection) => ({
  name: text(selection?.staffName),
  team: text(selection?.staffName) ? text(selection?.teamName) : "",
});

const PERIOD_COMPARE_FIELDS = ["mst", "company", "person_import", "person_export", "team", "effective_from", "effective_to", "status"];
const samePeriodValues = (before, after) =>
  PERIOD_COMPARE_FIELDS.every((field) => text(before?.[field]) === text(after?.[field]));

/** Sửa nguyên một giai đoạn. Không optimistic update; khi 409 stale/conflict giữ nguyên giá trị người dùng đang nhập. */
export default function EditPeriodDialog({ open, period, roster = null, onClose, onSaved, onReloadContext }) {
  const [personImport, setPersonImport] = useState({ name: period?.person_import || "", team: period?.team || "" });
  const [personExport, setPersonExport] = useState({ name: period?.person_export || "", team: period?.team || "" });
  const [effectiveFrom, setEffectiveFrom] = useState(period?.effective_from || "");
  const [effectiveTo, setEffectiveTo] = useState(period?.effective_to || "");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const team = personImport.team || personExport.team || period?.team || "";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFormError("");
    const nextPeriod = {
      ...period,
      person_import: personImport.name,
      person_export: personExport.name,
      team,
      effective_from: effectiveFrom,
      effective_to: effectiveTo,
    };
    if (samePeriodValues(period, nextPeriod)) {
      onClose?.();
      return;
    }
    const built = buildEditChange(period, nextPeriod);
    if (!built.ok) {
      setFormError(built.message);
      return;
    }

    setSaving(true);
    try {
      await applyMstChanges(built.changes, { source: MST_PERIODS_WRITE_SOURCE });
      await onSaved?.({ period: built.changes[0]?.row });
      toast.success(copy.toasts.periodSaved, { prefix: false });
      onClose?.();
    } catch (error) {
      if (isPeriodServerRefusal(error)) {
        setFormError(errorText(error));
        await onReloadContext?.();
      } else {
        toast.error(errorText(error), { prefix: false });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.editPeriodDialog.title}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{period?.mst}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={FIELD_WRAP_CLASS}>
              <span className={FIELD_LABEL_CLASS}>{copy.assignDialog.fields.personImport}</span>
              <SharedStaffCombobox
                value={personImport.name}
                teamValue={team}
                teams={roster?.teams ?? roster}
                onSelect={(selection) => setPersonImport(personSelection(selection))}
                disabled={saving}
                allowCustom={false}
                placeholder="Chọn nhân viên…"
                ariaLabel={copy.assignDialog.fields.personImport}
                searchAriaLabel={`${copy.assignDialog.fields.personImport}: tìm nhân viên`}
                buttonClassName={STAFF_BUTTON_CLASS}
                dataTestId="edit-person-import"
              />
            </div>
            <div className={FIELD_WRAP_CLASS}>
              <span className={FIELD_LABEL_CLASS}>{copy.assignDialog.fields.personExport}</span>
              <SharedStaffCombobox
                value={personExport.name}
                teamValue={team}
                teams={roster?.teams ?? roster}
                onSelect={(selection) => setPersonExport(personSelection(selection))}
                disabled={saving}
                allowCustom={false}
                placeholder="Chọn nhân viên…"
                ariaLabel={copy.assignDialog.fields.personExport}
                searchAriaLabel={`${copy.assignDialog.fields.personExport}: tìm nhân viên`}
                buttonClassName={STAFF_BUTTON_CLASS}
                dataTestId="edit-person-export"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className={FIELD_WRAP_CLASS}>
              <label htmlFor="edit-period-from" className={FIELD_LABEL_CLASS}>{copy.editPeriodDialog.effectiveFrom}</label>
              <Input
                id="edit-period-from"
                type="date"
                value={effectiveFrom}
                onChange={(event) => setEffectiveFrom(event.target.value)}
                disabled={saving}
                className="border-ds-border-strong bg-ds-surface-card text-ds-text-primary"
              />
            </div>
            <div className={FIELD_WRAP_CLASS}>
              <label htmlFor="edit-period-to" className={FIELD_LABEL_CLASS}>{copy.editPeriodDialog.effectiveTo}</label>
              <Input
                id="edit-period-to"
                type="date"
                value={effectiveTo}
                onChange={(event) => setEffectiveTo(event.target.value)}
                disabled={saving}
                className="border-ds-border-strong bg-ds-surface-card text-ds-text-primary"
              />
              <p className="text-xs text-ds-text-muted">{copy.editPeriodDialog.emptyEnd}</p>
            </div>
          </div>

          {formError ? <div className={ERROR_CLASS} role="alert">{formError}</div> : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>
              {copy.assignDialog.cancel}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? copy.assignDialog.saving : copy.saveButtons.editPeriod}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
