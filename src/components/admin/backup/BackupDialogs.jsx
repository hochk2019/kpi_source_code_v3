import React, { useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { BACKUP as copy } from "../adminCopy.js";

// admin-area-upgrade D5 (design 10.6): hai dialog phu cua muc Sao luu —
// 1) FolderDialog: doi thu muc luu tren may chu (giu mo khi server tra directory_not_writable).
// 2) UndoRestoreDialog: xac nhan truoc khi hoan tac lan khoi phuc gan nhat.

export function FolderDialog({
  initialDirectory,
  onCancel,
  onSave,
  directoryLocked = false,
  volumeDirectory = "",
}) {
  const [directory, setDirectory] = useState(initialDirectory || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(directory.trim() || null);
    } catch (apiError) {
      setError(apiError?.message || copy.toasts.actionError);
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => (!next && !busy ? onCancel() : null)}>
      <DialogContent className="max-w-md" aria-label={copy.folderDialog.title}>
        <DialogTitle asChild>
          <h2 className="text-base font-semibold text-ds-text-primary">{copy.folderDialog.title}</h2>
        </DialogTitle>
        <form onSubmit={submit} className="flex flex-col gap-3 pt-1">
          <div>
            <label htmlFor="backup-directory-input" className="block pb-1 text-sm font-medium text-ds-text-primary">
              {copy.folderDialog.field}
            </label>
            <input
              id="backup-directory-input"
              name="directory"
              value={directory}
              onChange={(event) => setDirectory(event.target.value)}
              placeholder={
                directoryLocked
                  ? volumeDirectory || copy.folderDialog.dockerPlaceholder
                  : copy.folderDialog.placeholder
              }
              autoComplete="off"
              className="h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 font-mono text-sm text-ds-text-primary"
            />
            <p className="pt-1 text-xs text-ds-text-muted">
              {directoryLocked ? copy.folderDialog.dockerHint : copy.folderDialog.hint}
            </p>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-ds-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
              {copy.folderDialog.cancel}
            </Button>
            <Button type="submit" disabled={busy}>
              {copy.folderDialog.save}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UndoRestoreDialog({ busy = false, onCancel, onConfirm }) {
  return (
    <AlertDialog open onOpenChange={(next) => (!next && !busy ? onCancel() : null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.undoDialog.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.undoDialog.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy} onClick={onCancel}>
            {copy.undoDialog.cancel}
          </AlertDialogCancel>
          <AlertDialogAction disabled={busy} onClick={onConfirm}>
            {copy.undoDialog.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
