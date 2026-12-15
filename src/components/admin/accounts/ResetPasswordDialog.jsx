import React from "react";

import { CopyIcon } from "lucide-react";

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
import { toast } from "@/shared/toast";
import { ACCOUNTS as copy, fillCopy } from "../adminCopy.js";

// admin-area-upgrade D3 (design 10.4, 4.4): hai dialog di kem nhau —
// 1) ResetPasswordDialog: xac nhan truoc khi dat lai mat khau (mat khau cu het hieu luc,
//    dang xuat moi may). KHONG bao gio co o nhap mat khau do quan tri vien go (design 4.4:
//    may chu sinh mat khau tam).
// 2) TemporaryPasswordDialog: hien mat khau tam DUNG MOT LAN sau tao moi/dat lai — copy duoc,
//    dong la mat. Ca tao moi (view) lan dat lai (panel) deu dung chung dialog nay.

export function TemporaryPasswordDialog({ username, password, onClose }) {
  const copyToClipboard = () => {
    window.navigator?.clipboard?.writeText?.(password)?.catch?.(() => {});
    toast.success(copy.toast.copied, { prefix: false });
  };
  return (
    <Dialog open onOpenChange={(next) => (!next ? onClose() : null)}>
      <DialogContent className="max-w-md" aria-label={fillCopy(copy.temporaryPassword.title, { u: username })}>
        <DialogTitle className="text-base font-semibold text-ds-text-primary">
          {fillCopy(copy.temporaryPassword.title, { u: username })}
        </DialogTitle>
        <p className="pt-1 text-sm text-ds-text-secondary">{copy.temporaryPassword.body}</p>
        <div className="pt-3">
          <span className="block pb-1 text-sm font-medium text-ds-text-primary">{copy.temporaryPassword.field}</span>
          <div className="flex items-center gap-2">
            <span
              aria-label={copy.temporaryPassword.field}
              className="flex h-9 min-w-0 flex-1 select-all items-center rounded-md border border-ds-border-strong bg-ds-surface-muted px-2 font-mono text-sm text-ds-text-primary"
            >
              {password}
            </span>
            <Button type="button" variant="outline" onClick={copyToClipboard}>
              <CopyIcon />
              {copy.temporaryPassword.copy}
            </Button>
          </div>
        </div>
        <div className="flex justify-end pt-4">
          <Button type="button" onClick={onClose}>
            {copy.temporaryPassword.done}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function ResetPasswordDialog({ username, busy = false, onCancel, onConfirm }) {
  return (
    <AlertDialog open onOpenChange={(next) => (!next && !busy ? onCancel() : null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{fillCopy(copy.resetConfirm.title, { u: username })}</AlertDialogTitle>
          <AlertDialogDescription>{copy.resetConfirm.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy} onClick={onCancel}>
            {copy.resetConfirm.cancel}
          </AlertDialogCancel>
          <AlertDialogAction disabled={busy} onClick={onConfirm}>
            {copy.resetConfirm.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
