import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { RESULT, fillCopy } from "../declarationsCopy.js";

// Hỏi trước khi xoá tờ khai (design 7.4, copy 7.8): tiêu đề đếm số tờ, câu khôi phục được,
// ô lý do KHÔNG bắt buộc. Lỗi máy chủ ném ngược qua promise của onSubmit, hiện role="alert".
// Dùng chung cho xoá một tờ trong panel (C4) và xoá hàng loạt (C6) — count điều khiển câu.

export default function ConfirmDeleteDialog({ open = false, count = 1, onClose = () => {}, onSubmit = async () => {} }) {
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

  const title = fillCopy(RESULT.deleteTitle, { n: count });

  const submit = async () => {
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
        <p className="text-sm text-ds-text-secondary">{RESULT.deleteBody}</p>
        <div className="flex flex-col gap-1">
          <label htmlFor="decl-delete-reason" className="text-sm font-medium text-ds-text-primary">
            {RESULT.deleteReason}
          </label>
          <input
            id="decl-delete-reason"
            type="text"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 py-2 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-ds-accent-ring"
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-ds-destructive-text">
            {error}
          </p>
        ) : null}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Huỷ
          </Button>
          <Button type="button" variant="destructive" onClick={submit} disabled={busy}>
            {fillCopy(RESULT.deleteConfirm, { n: count })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
