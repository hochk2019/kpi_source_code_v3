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
import { DIALOGS } from "../teamRosterCopy.js";

// Hộp thoại Cho đi làm lại (design 6.6): chọn Tổ, ngày đi làm lại mặc định today, sớm nhất là
// ngày nghỉ (leftOn), không vượt today. onSubmit trả promise — reject hiện câu máy chủ.
const LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const INPUT_CLASS = "border-ds-border-strong bg-ds-surface-card text-ds-text-primary";
const errorText = (error) => error?.message || String(error || "");

export default function ReturnMemberDialog({
  open,
  member,
  teams = [],
  today,
  onClose,
  onSubmit,
  onReload,
}) {
  const copy = DIALOGS.returnMember;
  const [teamId, setTeamId] = useState(teams[0]?.id ?? "");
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
      await onSubmit?.({ teamId, from });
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
            <label htmlFor="return-member-team" className={LABEL_CLASS}>{copy.fieldTeam}</label>
            <select
              id="return-member-team"
              value={teamId}
              onChange={(event) => setTeamId(event.target.value)}
              disabled={saving}
              className={`h-9 rounded-md border px-3 text-sm ${INPUT_CLASS}`}
            >
              {teams.map((team) => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="return-member-from" className={LABEL_CLASS}>{copy.fieldReturnedOn}</label>
            <DateInput
              id="return-member-from"
              value={from}
              min={member?.leftOn ?? undefined}
              max={today ?? undefined}
              onChange={(event) => setFrom(event.target.value)}
              disabled={saving}
              className={`h-9 text-sm ${INPUT_CLASS}`}
            />
          </div>
          {formError ? (
            <div role="alert" className="rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive">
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
            <Button type="submit" disabled={saving || !from || !teamId}>
              {saving ? DIALOGS.saving : copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
