import React, { useEffect, useRef, useState } from "react";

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
import { formatDisplayDate } from "../../../../packages/domain/src/format.js";
import { DIALOGS, fillCopy } from "../teamRosterCopy.js";

// Hộp thoại sửa ngày chuyển tổ/đi làm lại/vào tổ/nghỉ (design 5.3 spec team-roster-manager-dates),
// mẫu MoveMemberDialog: ngày mặc định là ngày đang ghi, max today. Chỉ move/return chạy preview
// sau debounce 300ms; checkbox chỉ hiện khi willChange > 0, tích sẵn. Nút lưu khoá khi ngày trùng
// ngày cũ hoặc preview đang chạy. preview_stale: chạy lại preview, giữ dialog mở.
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const errorText = (error) => error?.message || String(error || "");
const copy = DIALOGS.editPeriodDate;

const TITLES = { move: copy.titleMove, return: copy.titleReturn, start: copy.titleStart, leave: copy.titleLeave };

export default function EditPeriodDateDialog({ open, member, entry, today, previewDateChange, onClose, onSubmit, onReload }) {
  const [day, setDay] = useState(entry?.date ?? "");
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [ticked, setTicked] = useState(true);
  const [formError, setFormError] = useState("");
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);
  const timerRef = useRef(null);
  const requestRef = useRef(0);

  const kind = entry?.kind ?? "move";
  const hasPreview = kind === "move" || kind === "return";

  useEffect(() => {
    if (!open || !hasPreview || !day || !entry?.date || day === entry.date) {
      setPreview(null);
      setPreviewing(false);
      return undefined;
    }
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setPreviewing(true);
    timerRef.current = setTimeout(() => {
      previewDateChange({ memberId: member.id, from: entry.date, newFrom: day })
        .then((result) => {
          if (requestRef.current === requestId) setPreview(result ?? null);
        })
        .catch(() => {
          if (requestRef.current === requestId) setPreview(null);
        })
        .finally(() => {
          if (requestRef.current === requestId) setPreviewing(false);
        });
    }, 300);
    return () => clearTimeout(timerRef.current);
    // previewDateChange, member va entry co dinh trong suot vong doi dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, day, previewNonce]);

  const willChange = preview?.willChange ?? 0;
  const skippedReviewed = preview?.skippedReviewed ?? 0;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || previewing || !entry) return;
    setFormError("");
    setStale(false);
    setSaving(true);
    try {
      const command = kind === "leave"
        ? { type: "changeLeaveDate", memberId: member.id, leftOn: entry.date, newLeftOn: day }
        : { type: "changePeriodStart", memberId: member.id, from: entry.date, newFrom: day };
      if (kind !== "leave" && ticked && willChange > 0) {
        command.updateDeclarations = true;
        command.expectedDeclarations = willChange;
        if (preview?.changeFingerprint) command.expectedDeclarationFingerprint = preview.changeFingerprint;
      }
      await onSubmit?.(command);
      onClose?.();
    } catch (error) {
      if (error?.code === "preview_stale") {
        // Xem lai tu dau: tang nonce de effect chay lai preview, giu dialog mo.
        setFormError(errorText(error));
        setPreviewNonce((nonce) => nonce + 1);
      } else {
        setFormError(errorText(error));
        setStale(error?.code === "roster_stale");
      }
    } finally {
      setSaving(false);
    }
  };

  if (!entry) return null;
  const description = kind === "move"
    ? fillCopy(copy.descMove, { name: member?.name, fromTeam: entry.fromTeam, team: entry.team })
    : fillCopy(copy.descOther, { name: member?.name, team: entry.team });

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent className="border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{TITLES[kind]}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <p className="text-sm text-ds-text-primary">{fillCopy(copy.currentLine, { date: formatDisplayDate(entry.date) })}</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-period-date-day" className={LABEL_CLASS}>{copy.fieldDay}</label>
            <DateInput
              id="edit-period-date-day"
              value={day}
              max={today}
              onChange={(event) => setDay(event.target.value)}
              disabled={saving}
              className="h-9 border-ds-border-strong bg-ds-surface-card text-sm text-ds-text-primary"
            />
          </div>
          <p className="text-xs text-ds-text-secondary">{copy.note}</p>
          {willChange > 0 ? (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ds-text-primary">
              <input
                type="checkbox"
                checked={ticked}
                onChange={(event) => setTicked(event.target.checked)}
                disabled={saving}
                className="accent-ds-accent"
              />
              {fillCopy(copy.updateDeclarations, {
                n: willChange,
                fromDate: formatDisplayDate(preview.fromDate),
                toDate: formatDisplayDate(preview.toDate),
                toTeam: preview.toTeam,
              })}
            </label>
          ) : null}
          {skippedReviewed > 0 ? (
            <p className="text-xs text-ds-text-secondary">{fillCopy(copy.keepReviewed, { a: skippedReviewed })}</p>
          ) : null}
          {hasPreview && preview && willChange === 0 ? (
            <p className="text-xs text-ds-text-secondary">{copy.noDeclarations}</p>
          ) : null}
          {formError ? (
            <div className={ERROR_CLASS} role="alert">
              <p>{formError}</p>
              {stale ? (
                <button
                  type="button"
                  onClick={() => onReload?.()}
                  className="mt-1.5 text-sm font-medium text-ds-accent hover:underline underline-offset-2"
                >
                  {DIALOGS.reloadData}
                </button>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={saving}>
              {copy.cancel}
            </Button>
            <Button type="submit" disabled={saving || previewing || !day || day === entry.date}>
              {saving ? DIALOGS.saving : copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
