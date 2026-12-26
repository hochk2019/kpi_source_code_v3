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

// Hộp thoại Chuyển tổ (design 6.6): select Tổ mới không có tổ hiện tại, ngày mặc định today và
// max today. Đổi tổ/ngày thì gọi previewMove một lần sau debounce 300ms. Checkbox chỉ hiện khi
// willChange > 0, tích sẵn; bỏ tích thì lệnh không mang updateDeclarations/expectedDeclarations.
// Không gửi lệnh khi preview đang chạy. preview_stale: chạy lại preview, giữ dialog mở.
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const errorText = (error) => error?.message || String(error || "");
const copy = DIALOGS.moveMember;

export default function MoveMemberDialog({ open, member, fromTeam, teams = [], today, previewMove, onClose, onSubmit, onReload }) {
  const targets = teams.filter((team) => team.id !== fromTeam?.id);
  const [toTeamId, setToTeamId] = useState(targets[0]?.id ?? "");
  const [from, setFrom] = useState(today ?? "");
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [ticked, setTicked] = useState(true);
  const [formError, setFormError] = useState("");
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);
  const timerRef = useRef(null);
  const requestRef = useRef(0);

  const toTeam = teams.find((team) => team.id === toTeamId) ?? null;

  useEffect(() => {
    if (!open || !toTeamId || !from) return undefined;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setPreviewing(true);
    timerRef.current = setTimeout(() => {
      previewMove({ memberId: member.id, toTeamId, from })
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
    // previewMove va member co dinh trong suot vong doi dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, toTeamId, from, previewNonce]);

  const willChange = preview?.willChange ?? 0;
  const skippedReviewed = preview?.skippedReviewed ?? 0;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || previewing) return;
    setFormError("");
    setStale(false);
    setSaving(true);
    try {
      const command = { type: "moveMember", memberId: member.id, toTeamId, from };
      if (ticked && willChange > 0) {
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

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent className="border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.submit}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{member?.name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="move-dialog-team" className={LABEL_CLASS}>{copy.fieldTeam}</label>
            <select
              id="move-dialog-team"
              value={toTeamId}
              onChange={(event) => setToTeamId(event.target.value)}
              disabled={saving}
              className="h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary"
            >
              {targets.map((team) => (
                <option key={team.id} value={team.id}>{team.name}{team.kind === "management" ? copy.managementSuffix : ""}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="move-dialog-from" className={LABEL_CLASS}>{copy.fieldFrom}</label>
            <DateInput
              id="move-dialog-from"
              value={from}
              max={today}
              onChange={(event) => setFrom(event.target.value)}
              disabled={saving}
              className="h-9 border-ds-border-strong bg-ds-surface-card text-sm text-ds-text-primary"
            />
          </div>
          {fromTeam && toTeam ? (
            <p className="text-xs text-ds-text-secondary">
              {fillCopy(copy.note, { date: formatDisplayDate(from), fromTeam: fromTeam.name, toTeam: toTeam.name })}
            </p>
          ) : null}
          {member?.isLead && fromTeam ? (
            <p className="text-xs text-ds-warning-text">
              {fillCopy(copy.leadWarning, { name: member.name, fromTeam: fromTeam.name })}
            </p>
          ) : null}
          {willChange > 0 ? (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ds-text-primary">
              <input
                type="checkbox"
                checked={ticked}
                onChange={(event) => setTicked(event.target.checked)}
                disabled={saving}
                className="accent-ds-accent"
              />
              {fillCopy(copy.updateDeclarations, { n: willChange })}
            </label>
          ) : null}
          {skippedReviewed > 0 ? (
            <p className="text-xs text-ds-text-secondary">{fillCopy(copy.keepReviewed, { m: skippedReviewed })}</p>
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
            <Button type="submit" disabled={saving || previewing || !toTeamId || !from}>
              {saving ? DIALOGS.saving : copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
