import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { computeAgencyLabel } from "../../../packages/domain/src/agencyLabel.js";
import { validateAgencyForm } from "./model/agencyCatalogModel.js";
import { HQ_AGENCY_CATALOG_COPY, fillAgencyCopy } from "./hqAgencyCatalogCopy.js";
import AgencyCommercialConflict from "./AgencyCommercialConflict.jsx";

const copy = HQ_AGENCY_CATALOG_COPY;

const inputClass = "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus:outline-none focus:ring-2 focus:ring-ds-accent-ring disabled:bg-ds-surface-muted disabled:text-ds-text-muted";
const labelClass = "flex flex-col gap-1 text-sm font-medium text-ds-text-primary";

export default function AgencyFormDialog({ open, mode = "add", item = null, items = [], api, onClose, onSaved }) {
  const [values, setValues] = useState(() => ({
    taxCode: item?.taxCode ?? "",
    fullName: item?.fullName ?? "",
    shortName: item?.shortName ?? "",
  }));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const isEdit = mode === "edit";
  const usageCount = Number(item?.usageCount) || 0;
  const preview = useMemo(() => {
    if (isEdit && usageCount > 0) return item?.label ?? "";
    return computeAgencyLabel(values);
  }, [isEdit, item?.label, usageCount, values]);

  const updateField = (field) => (event) => {
    setValues((current) => ({ ...current, [field]: event.target.value }));
    setError(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const plan = validateAgencyForm({
      action: isEdit ? "update" : "create",
      values,
      existing: items,
      current: item,
    });
    if (!plan.ok) {
      setError({ message: plan.message });
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = isEdit
        ? await api.update(item.id, plan.value)
        : await api.create(plan.value);
      onSaved?.(saved?.item ?? plan.value, isEdit ? "edit" : "add");
    } catch (caught) {
      setError({ message: caught?.message || copy.formSaveError, code: caught?.code, details: caught?.details });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !saving) onClose?.(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">
            {isEdit ? fillAgencyCopy(copy.dialogTitles.edit, { label: item?.label ?? "" }) : copy.dialogTitles.add}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <label className={labelClass} htmlFor="agency-tax-code">
            <span>{copy.fields.taxCode}</span>
            <input id="agency-tax-code" className={inputClass} value={values.taxCode} onChange={updateField("taxCode")} inputMode="numeric" />
          </label>
          <label className={labelClass} htmlFor="agency-full-name">
            <span>{copy.fields.fullName}</span>
            <input id="agency-full-name" className={inputClass} value={values.fullName} onChange={updateField("fullName")} />
          </label>
          <div className={labelClass}>
            <label htmlFor="agency-short-name">{copy.fields.shortName}</label>
            <input id="agency-short-name" className={inputClass} value={values.shortName} onChange={updateField("shortName")} disabled={usageCount > 0} aria-describedby="agency-short-name-hint" />
            <span id="agency-short-name-hint" className="text-xs font-normal text-ds-text-muted">{copy.shortNameHint}</span>
          </div>
          {usageCount > 0 ? (
            <p className="text-sm text-ds-warning-text">{fillAgencyCopy(copy.lockedNote, { n: usageCount })}</p>
          ) : null}
          <p className="text-sm font-medium text-ds-text-secondary" data-testid="agency-label-preview">
            {fillAgencyCopy(copy.labelPreview, { label: preview || "—" })}
          </p>
          <AgencyCommercialConflict error={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>{copy.buttons.cancel}</Button>
            <Button type="submit" disabled={saving}>
              {saving ? copy.buttons.saving : (isEdit ? copy.buttons.save : copy.buttons.add)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
