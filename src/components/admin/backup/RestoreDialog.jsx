import React, { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { toast } from "@/shared/toast";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { adminApi } from "../adminApi.js";
import { BACKUP as copy, FRAME, fillCopy } from "../adminCopy.js";
import { formatDateTime, formatNumber } from "../adminFormat.js";

// admin-area-upgrade D5 (design 8.3, 8.4, 10.6): hop thoai khoi phuc du lieu.
// - Khi mo: goi POST /backups/:id/restore-preview de lay bang so sanh dong (7 bang +
//   otherTablesDiffer).
// - Nut Khoi phuc du lieu vo hieu cho toi khi go dung KHOI PHUC (trim, khong phan biet
//   hoa/thuong) va nhap mat khau cua chinh minh.
// - Sau MOI phan hoi (thanh cong hay 403 wrong_password / loi khac): xoa trang o mat khau.
//   Khi loi van giu dialog mo voi nguyen cau cua may chu.

const FIELD_CLASS =
  "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

function renderDiffCell(current, after) {
  const diff = Number(after) - Number(current);
  if (diff < 0) {
    return (
      <span className="font-medium text-ds-destructive">
        {fillCopy(copy.restoreDialog.diffLess, { n: formatNumber(Math.abs(diff)) })}
      </span>
    );
  }
  if (diff > 0) {
    return (
      <span className="font-medium text-ds-info">
        {fillCopy(copy.restoreDialog.diffMore, { n: formatNumber(diff) })}
      </span>
    );
  }
  return <span className="text-ds-text-muted">{copy.restoreDialog.diffSame}</span>;
}

export default function RestoreDialog({ backup, onClose, onRestored }) {
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewError, setPreviewError] = useState(null);
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const passwordRef = useRef(null);

  const loadPreview = useCallback(() => {
    setPreviewLoading(true);
    setPreviewError(null);
    adminApi
      .previewRestore(backup.id)
      .then((result) => {
        setPreview(result);
        setPreviewLoading(false);
      })
      .catch((apiError) => {
        setPreviewError(apiError?.message || FRAME.loadError);
        setPreviewLoading(false);
      });
  }, [backup.id]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const targetTime = formatDateTime(preview?.createdAt || backup.createdAt);
  const titleText = fillCopy(copy.restoreDialog.title, { giờ: targetTime });
  const phraseOk = confirmText.trim().toUpperCase() === "KHOI PHUC";
  const canSubmit = !submitting && !previewLoading && !previewError && preview?.valid !== false && phraseOk && password.length > 0;

  const submit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await adminApi.restoreBackup(backup.id, { confirm: confirmText, password });
      setPassword("");
      toast.success(fillCopy(copy.toasts.restored, { giờ: targetTime }), { prefix: false });
      onRestored();
    } catch (apiError) {
      setPassword("");
      setSubmitError(apiError?.message || copy.toasts.actionError);
      setSubmitting(false);
      if (apiError?.code === "wrong_password") {
        passwordRef.current?.focus();
      }
    }
  };

  return (
    <Dialog open onOpenChange={(next) => (!next && !submitting ? onClose() : null)}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto" aria-label={titleText}>
        <DialogTitle asChild>
          <h2 className="text-base font-semibold text-ds-text-primary">{titleText}</h2>
        </DialogTitle>

        {previewLoading ? (
          <p className="py-4 text-sm text-ds-text-muted" role="status">
            {FRAME.loading}
          </p>
        ) : previewError ? (
          <div className="flex flex-col gap-3 py-2">
            <p role="alert" className="text-sm text-ds-destructive">
              {previewError}
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                {copy.restoreDialog.cancel}
              </Button>
              <Button type="button" onClick={loadPreview}>
                {FRAME.reload}
              </Button>
            </div>
          </div>
        ) : preview?.valid === false ? (
          <div className="flex flex-col gap-3 py-2">
            <p
              role="alert"
              className="rounded-md border border-ds-destructive/40 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive"
            >
              {preview.reason || copy.toasts.actionError}
            </p>
            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={onClose}>
                {copy.restoreDialog.cancel}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-3 pt-1">
            <p
              role="alert"
              className="rounded-md border border-ds-destructive/40 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive"
            >
              {fillCopy(copy.restoreDialog.alert, { giờ: targetTime })}
            </p>

            <div className="overflow-x-auto rounded-md border border-ds-border-subtle bg-ds-surface-card">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-muted">
                    {copy.restoreDialog.head.map((head, index) => (
                      <th key={head} scope="col" className={cn("px-3 py-1.5 font-medium", index > 0 && "text-right")}>
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ds-border-subtle">
                  {(preview?.rows ?? []).map((row) => (
                    <tr key={row.label}>
                      <td className="px-3 py-1.5 text-ds-text-primary">{row.label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-ds-text-secondary">
                        {formatNumber(row.current)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-ds-text-primary">
                        {formatNumber(row.after)}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{renderDiffCell(row.current, row.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview?.otherTablesDiffer > 0 ? (
              <p className="text-xs text-ds-text-secondary">
                {fillCopy(copy.restoreDialog.otherTablesDiffer, { n: formatNumber(preview.otherTablesDiffer) })}
              </p>
            ) : null}

            <p className="text-xs leading-relaxed text-ds-text-secondary">{copy.restoreDialog.safetyNote}</p>
            <p className="text-xs leading-relaxed text-ds-text-secondary">{copy.restoreDialog.maintenanceNote}</p>

            <div>
              <label htmlFor="restore-confirm-input" className="block pb-1 text-sm font-medium text-ds-text-primary">
                {copy.restoreDialog.confirmLabel}
              </label>
              <input
                id="restore-confirm-input"
                name="confirm"
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
                autoComplete="off"
                className={FIELD_CLASS}
              />
            </div>

            <div>
              <label htmlFor="restore-password-input" className="block pb-1 text-sm font-medium text-ds-text-primary">
                {copy.restoreDialog.passwordLabel}
              </label>
              <input
                id="restore-password-input"
                ref={passwordRef}
                name="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                className={FIELD_CLASS}
              />
            </div>

            {submitError ? (
              <p role="alert" className="text-sm text-ds-destructive">
                {submitError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
                {copy.restoreDialog.cancel}
              </Button>
              <Button type="submit" variant="destructive" disabled={!canSubmit}>
                {submitting ? copy.restoreDialog.running : copy.restoreDialog.submit}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
