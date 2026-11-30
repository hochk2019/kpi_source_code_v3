import React, { useState } from "react";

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
import { buildEndChange } from "../model/periodChanges.js";
import { MST_PERIODS_WRITE_SOURCE } from "../model/writeSource.js";
import { MST_PERIODS_COPY } from "../mstPeriodsCopy.js";
import { isPeriodServerRefusal } from "./assignSave.js";

const copy = MST_PERIODS_COPY;
const errorText = (error) => error?.message || String(error || "");
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";

/** Kết thúc một giai đoạn bằng đúng một update effective_to. */
export default function EndPeriodDialog({ open, period, onClose, onSaved, onReloadContext }) {
  const [endDate, setEndDate] = useState(period?.effective_to || "");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFormError("");
    const built = buildEndChange(period, endDate);
    if (!built.ok) {
      setFormError(built.message);
      return;
    }

    setSaving(true);
    try {
      await applyMstChanges(built.changes, { source: MST_PERIODS_WRITE_SOURCE });
      await onSaved?.({ period: built.changes[0]?.row });
      toast.success(copy.toasts.periodEnded, { prefix: false });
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
      <DialogContent className="border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.endPeriodDialog.title}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{period?.mst}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="end-period-date" className="text-sm font-medium text-ds-text-primary">
              {copy.endPeriodDialog.endDate}
            </label>
            <Input
              id="end-period-date"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              disabled={saving}
              className="border-ds-border-strong bg-ds-surface-card text-ds-text-primary"
            />
          </div>
          {formError ? <div className={ERROR_CLASS} role="alert">{formError}</div> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>
              {copy.assignDialog.cancel}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? copy.assignDialog.saving : copy.saveButtons.endPeriod}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
