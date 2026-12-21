import React, { useState } from "react";

import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DIALOGS, fillCopy } from "../teamRosterCopy.js";

// Hộp thoại Cho nghỉ (design 6.6): ngày nghỉ mặc định today, không vượt today. Câu lưu ý luôn
// hiện; câu MST + link chuyển giao chỉ khi người đó đang giữ MST; câu tài khoản chỉ khi có
// tài khoản nhìn thấy. Nút destructive. onSubmit trả promise — reject hiện câu máy chủ.
const LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const INPUT_CLASS = "border-ds-border-strong bg-ds-surface-card text-ds-text-primary";
const NOTE_CLASS = "text-sm text-ds-text-secondary";
const errorText = (error) => error?.message || String(error || "");

export default function LeaveMemberDialog({
  open,
  member,
  today,
  mstCount = 0,
  username = null,
  onClose,
  onSubmit,
  onReload,
}) {
  const copy = DIALOGS.leaveMember;
  const [from, setFrom] = useState(today ?? "");
  const [formError, setFormError] = useState("");
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFormError("");
    setStale(false);
    setSaving(true);
    try {
      await onSubmit?.({ from });
      onClose?.();
    } catch (error) {
      setFormError(errorText(error));
      setStale(error?.code === "roster_stale");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent className="border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.submit}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{member?.name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="leave-member-from" className={LABEL_CLASS}>{copy.fieldLeftOn}</label>
            <DateInput
              id="leave-member-from"
              value={from}
              max={today ?? undefined}
              onChange={(event) => setFrom(event.target.value)}
              disabled={saving}
              className={`h-9 text-sm ${INPUT_CLASS}`}
            />
          </div>
          <p className={NOTE_CLASS}>{fillCopy(copy.note, { name: member?.name ?? "" })}</p>
          {mstCount > 0 ? (
            <p className={NOTE_CLASS}>
              {fillCopy(copy.mstWarning, { n: mstCount })}{" "}
              <a
                href={`?tab=mst-hq&mstTab=mst&staff=${encodeURIComponent(member?.name ?? "")}`}
                className="text-ds-accent hover:underline underline-offset-2"
              >
                {copy.handoverInMst}
              </a>
            </p>
          ) : null}
          {username ? <p className={NOTE_CLASS}>{fillCopy(copy.accountNote, { username })}</p> : null}
          {formError ? (
            <div role="alert" className="rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive">
              <p>{formError}</p>
              {stale ? (
                <button
                  type="button"
                  onClick={() => onReload?.()}
                  className="mt-1 text-ds-accent hover:underline underline-offset-2"
                >
                  {DIALOGS.reloadData}
                </button>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="submit" variant="destructive" disabled={saving || !from}>
              {copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
