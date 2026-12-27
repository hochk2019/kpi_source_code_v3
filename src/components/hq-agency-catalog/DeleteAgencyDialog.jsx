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
import { HQ_AGENCY_CATALOG_COPY, fillAgencyCopy } from "./hqAgencyCatalogCopy.js";
import AgencyCommercialConflict from "./AgencyCommercialConflict.jsx";

const copy = HQ_AGENCY_CATALOG_COPY;

export default function DeleteAgencyDialog({ open, item, api, onClose, onDeleted }) {
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const usageCount = Number(item?.usageCount) || 0;
  const blocked = usageCount > 0;

  const confirm = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.remove(item.id);
      onDeleted?.(item);
    } catch (caught) {
      setError({ message: caught?.message || copy.deleteError, code: caught?.code, details: caught?.details });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen && !saving) onClose?.(); }}>
      <DialogContent className="border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">
            {fillAgencyCopy(copy.deleteTitle, { label: item?.label ?? "" })}
          </DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">
            {blocked ? fillAgencyCopy(copy.deleteBlocked, { n: usageCount }) : copy.deleteBody}
          </DialogDescription>
        </DialogHeader>
        <AgencyCommercialConflict error={error} />
        <DialogFooter>
          {blocked ? (
            <Button type="button" variant="outline" onClick={() => onClose?.()}>{copy.close}</Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>{copy.buttons.cancel}</Button>
              <Button type="button" variant="destructive" onClick={confirm} disabled={saving}>
                {saving ? copy.buttons.saving : copy.deleteConfirm}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
