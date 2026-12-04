import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DETAIL as copy, fillCopy } from "../pointSlipsCopy.js";

// Hộp thoại từ chối phiếu (design 5.5, copy 6.4): dùng chung cho từ chối một phiếu trong panel
// và từ chối hàng loạt. Ô lý do bắt buộc — rỗng thì hiện câu reason_required, không gửi gì.
// Lỗi máy chủ được ném ngược lại qua promise của onSubmit và hiện trong role="alert".

export default function RejectDialog({ open = false, count = 1, onClose = () => {}, onSubmit = async () => {} }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("");
      setError("");
      setBusy(false);
    }
  }, [open]);

  const title = count > 1 ? fillCopy(copy.rejectTitleBulk, { n: count }) : copy.rejectTitle;

  const submit = async () => {
    if (!reason.trim()) {
      setError(copy.rejectReasonRequired);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(reason.trim());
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
        <p className="text-sm text-ds-text-secondary">{copy.rejectText}</p>
        <div className="flex flex-col gap-1">
          <label htmlFor="reject-reason" className="text-sm font-medium text-ds-text-primary">
            {copy.rejectLabel}
          </label>
          <textarea
            id="reject-reason"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={copy.rejectPlaceholder}
            className="w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 py-2 text-sm text-ds-text-primary placeholder:text-ds-text-muted focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-ds-destructive-text">
            {error}
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            {copy.rejectBack}
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={submit}>
            {copy.rejectConfirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
