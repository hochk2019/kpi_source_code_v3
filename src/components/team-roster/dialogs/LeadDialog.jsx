import React, { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DIALOGS } from "../teamRosterCopy.js";

// Hộp thoại Chọn trưởng tổ (design 6.6): radio các thành viên của tổ + "Không có trưởng tổ".
// onSubmit(memberId|null) trả promise — resolve là đóng; lỗi ở lại trong hộp role="alert".
const copy = DIALOGS.chooseLead;
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const errorText = (error) => error?.message || String(error || "");
const NO_LEAD = "__none__";

export default function LeadDialog({ open, team, onClose, onSubmit, onReload }) {
  const members = team?.members ?? [];
  const currentLead = team?.leadMemberId ?? null;
  const [selected, setSelected] = useState(currentLead ?? NO_LEAD);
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
      await onSubmit?.(selected === NO_LEAD ? null : selected);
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
          <DialogDescription className="text-sm text-ds-text-secondary">{team?.name}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={copy.submit}>
            {members.map((member) => (
              <label key={member.id} className="flex cursor-pointer items-center gap-2 text-sm text-ds-text-primary">
                <input
                  type="radio"
                  name="team-lead"
                  value={member.id}
                  checked={selected === member.id}
                  onChange={() => setSelected(member.id)}
                  disabled={saving}
                  autoFocus={selected === member.id}
                  className="accent-ds-accent"
                />
                {member.name}
              </label>
            ))}
            <label className="flex cursor-pointer items-center gap-2 text-sm text-ds-text-primary">
              <input
                type="radio"
                name="team-lead"
                value={NO_LEAD}
                checked={selected === NO_LEAD}
                onChange={() => setSelected(NO_LEAD)}
                disabled={saving}
                autoFocus={selected === NO_LEAD}
                className="accent-ds-accent"
              />
              {copy.noLeadOption}
            </label>
            <p className="text-xs text-ds-text-secondary">{copy.note}</p>
          </div>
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
            <Button type="submit" disabled={saving}>
              {saving ? DIALOGS.saving : copy.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
