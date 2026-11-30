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

const copy = HQ_AGENCY_CATALOG_COPY;

export default function DeleteAgencyDialog({ open, item, api, onClose, onDeleted }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const usageCount = Number(item?.usageCount) || 0;
  const blocked = usageCount > 0;

  const confirm = async () => {
    setSaving(true);
    setError("");
    try {
      await api.remove(item.id);
      onDeleted?.(item);
    } catch (caught) {
      setError(caught?.message || "Không xóa được đại lý.");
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
        {error ? <p className="text-sm text-ds-destructive" role="alert">{error}</p> : null}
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
