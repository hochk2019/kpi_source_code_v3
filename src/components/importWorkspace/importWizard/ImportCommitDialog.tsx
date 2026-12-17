import { useRef } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { ImportPreviewSummary } from '../importWorkspaceTypes';
import type { ImportSourceKind } from './importWizardMachine';

export interface ImportCommitDialogProps {
  open: boolean;
  source: ImportSourceKind;
  summary: ImportPreviewSummary;
  restoreDeleted?: boolean;
  /** Khoảng ngày ECUS, dùng cho mô tả của nguồn `ecus`. */
  range?: { from: string; to: string };
  onConfirm: () => void;
  onCancel: () => void;
  pending: boolean;
  /** Gọi khi đóng xong để trả focus về nút "Bắt đầu nhập". */
  onCloseFocus?: () => void;
}

/** Hộp thoại xác nhận ghi (AlertDialog). `pending` → khóa 2 nút và Esc không đóng. */
export function ImportCommitDialog({
  open,
  source,
  summary,
  restoreDeleted = true,
  range,
  onConfirm,
  onCancel,
  pending,
  onCloseFocus,
}: ImportCommitDialogProps) {
  const { dialog } = IMPORT_COPY;
  const firedRef = useRef(false);
  if (!open) firedRef.current = false;
  const skippedRestore = !restoreDeleted ? (summary.restored ?? 0) : 0;
  const effectiveInsert = Math.max(0, summary.toInsert - skippedRestore);
  const description =
    source === 'ecus'
      ? formatCopy(dialog.descriptionEcus, { from: range?.from ?? '', to: range?.to ?? '' })
      : formatCopy(dialog.description, { toInsert: effectiveInsert, toUpdate: summary.toUpdate });

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <AlertDialogContent
        onEscapeKeyDown={(e) => {
          if (pending) e.preventDefault();
        }}
        onCloseAutoFocus={(e) => {
          if (onCloseFocus) {
            e.preventDefault();
            onCloseFocus();
          }
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>
            {formatCopy(dialog.title, { total: effectiveInsert + summary.toUpdate })}
          </AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{dialog.cancel}</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              if (pending || firedRef.current) return;
              firedRef.current = true;
              onConfirm();
            }}
          >
            {dialog.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
