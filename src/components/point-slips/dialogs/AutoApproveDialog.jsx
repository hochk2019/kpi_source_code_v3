import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/shared/toast";
import { AUTO_APPROVE as copy } from "../pointSlipsCopy.js";

// Xác nhận bật/tắt duyệt tự động (design 5.7, copy 6.6). enabled là trạng thái HIỆN TẠI;
// nút xác nhận gửi trạng thái ngược lại qua onSubmit của trang.

export default function AutoApproveDialog({
  open = false,
  enabled = false,
  onClose = () => {},
  onSubmit = async () => {},
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError("");
    setBusy(false);
  }, [open]);

  const target = !enabled;
  const title = target ? copy.onTitle : copy.offTitle;
  const text = target ? copy.onText : copy.offText;
  const confirmLabel = target ? copy.onConfirm : copy.offConfirm;
  const cancelLabel = target ? copy.onCancel : copy.offCancel;
  const toastText = target ? copy.toastOn : copy.toastOff;

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await onSubmit(target);
      toast.success(toastText, { prefix: false });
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
        <DialogDescription className="text-sm text-ds-text-secondary">{text}</DialogDescription>
        {error ? (
          <p role="alert" className="text-sm text-ds-destructive-text">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={submit}>
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
