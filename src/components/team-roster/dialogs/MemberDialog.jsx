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
import { Input } from "@/components/ui/input";
import { DIALOGS } from "../teamRosterCopy.js";

// Hộp thoại Thêm nhân viên / Sửa thông tin (design 6.6). Thêm: có select Tổ; sửa: không có Tổ,
// đổi tên thì hiện câu lưu ý tên cũ. Tối đa 5 ô tên gọi khác. onSubmit trả promise — resolve đóng,
// reject hiện câu máy chủ trong role="alert"; roster_stale thêm nút "Tải lại".
const MAX_ALIASES = 5;
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const INPUT_CLASS = "border-ds-border-strong bg-ds-surface-card text-ds-text-primary";
const errorText = (error) => error?.message || String(error || "");

export default function MemberDialog({ open, mode, member = null, teams = [], initialTeamId = "", initialName = "", onClose, onSubmit, onReload }) {
  const copyFor = mode === "edit" ? DIALOGS.editMember : DIALOGS.addMember;
  const [name, setName] = useState(member?.name ?? initialName ?? "");
  const [teamId, setTeamId] = useState(initialTeamId || teams[0]?.id || "");
  const [aliases, setAliases] = useState(() => (member?.aliases?.length ? [...member.aliases] : [""]));
  const [notes, setNotes] = useState(member?.notes ?? "");
  const [formError, setFormError] = useState("");
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);

  const nameChanged = mode === "edit" && name.trim() !== (member?.name ?? "");

  const setAlias = (index, value) => {
    setAliases((current) => current.map((alias, position) => (position === index ? value : alias)));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFormError("");
    setStale(false);
    setSaving(true);
    try {
      await onSubmit?.({
        name: name.trim(),
        teamId,
        aliases: aliases.map((alias) => alias.trim()).filter(Boolean),
        notes: notes.trim(),
      });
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
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copyFor.submit}</DialogTitle>
          {mode === "edit" ? (
            <DialogDescription className="text-sm text-ds-text-secondary">{member?.name}</DialogDescription>
          ) : null}
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-dialog-name" className={LABEL_CLASS}>{copyFor.fieldName}</label>
            <Input
              id="member-dialog-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={saving}
              autoFocus
              className={INPUT_CLASS}
            />
            {nameChanged ? <p className="text-xs text-ds-text-secondary">{DIALOGS.editMember.renameNote}</p> : null}
          </div>
          {mode !== "edit" ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="member-dialog-team" className={LABEL_CLASS}>{copyFor.fieldTeam}</label>
              <select
                id="member-dialog-team"
                value={teamId}
                onChange={(event) => setTeamId(event.target.value)}
                disabled={saving}
                className="h-9 rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary"
              >
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>{team.name}</option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5">
            {aliases.map((alias, index) => (
              <div key={index} className="flex flex-col gap-1">
                <label htmlFor={`member-dialog-alias-${index}`} className={index === 0 ? LABEL_CLASS : "sr-only"}>
                  {copyFor.fieldAliases}
                </label>
                <Input
                  id={`member-dialog-alias-${index}`}
                  value={alias}
                  onChange={(event) => setAlias(index, event.target.value)}
                  disabled={saving}
                  className={INPUT_CLASS}
                />
              </div>
            ))}
            {aliases.length < MAX_ALIASES ? (
              <button
                type="button"
                onClick={() => setAliases((current) => [...current, ""])}
                className="self-start text-sm font-medium text-ds-accent hover:underline underline-offset-2"
              >
                {copyFor.addAlias}
              </button>
            ) : null}
            <p className="text-xs text-ds-text-secondary">{copyFor.aliasNote}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-dialog-notes" className={LABEL_CLASS}>{copyFor.fieldNotes}</label>
            <Input
              id="member-dialog-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={saving}
              className={INPUT_CLASS}
            />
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
            <Button type="submit" disabled={saving || !name.trim()}>
              {saving ? DIALOGS.saving : copyFor.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
