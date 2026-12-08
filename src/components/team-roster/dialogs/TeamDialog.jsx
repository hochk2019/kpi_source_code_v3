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

// Hộp thoại Thêm tổ / Đổi tên tổ (design 6.6): một trường "Tên tổ", Enter gửi, nút gửi hiện
// "Đang lưu…" và khóa khi đang chạy; lỗi máy chủ ở lại trong hộp với role="alert"; roster_stale
// thêm nút "Tải lại" nạp lại overview nhưng giữ hộp mở. onSubmit trả promise — resolve là đóng.
const copy = DIALOGS;
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const errorText = (error) => error?.message || String(error || "");

export default function TeamDialog({ open, mode, initialName = "", teamName = "", managementExists = false, onClose, onSubmit, onReload }) {
  const copyFor = mode === "rename" ? copy.renameTeam : copy.addTeam;
  const [name, setName] = useState(initialName);
  const [kind, setKind] = useState("team");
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
      await onSubmit?.(name.trim(), kind === "management" ? "management" : undefined);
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
          {mode === "rename" ? (
            <DialogDescription className="text-sm text-ds-text-secondary">{teamName}</DialogDescription>
          ) : null}
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          {mode !== "rename" && !managementExists ? (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="text-sm font-medium text-ds-text-primary">{copy.addTeam.kindLabel}</legend>
              <label className="flex items-center gap-2 text-sm text-ds-text-primary">
                <input
                  type="radio"
                  name="team-kind"
                  value="team"
                  checked={kind === "team"}
                  onChange={() => setKind("team")}
                  disabled={saving}
                />
                {copy.addTeam.kindTeam}
              </label>
              <label className="flex items-center gap-2 text-sm text-ds-text-primary">
                <input
                  type="radio"
                  name="team-kind"
                  value="management"
                  checked={kind === "management"}
                  onChange={() => {
                    setKind("management");
                    if (!name.trim()) setName(copy.addTeam.managementDefaultName);
                  }}
                  disabled={saving}
                />
                {copy.addTeam.kindManagement}
              </label>
              {kind === "management" ? (
                <p className="text-xs text-ds-text-secondary">{copy.addTeam.managementNote}</p>
              ) : null}
            </fieldset>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="team-dialog-name" className="text-sm font-medium text-ds-text-primary">
              {copyFor.fieldName}
            </label>
            <Input
              id="team-dialog-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={saving}
              autoFocus
              className="border-ds-border-strong bg-ds-surface-card text-ds-text-primary"
            />
            {mode === "rename" ? (
              <p className="text-xs text-ds-text-secondary">{copy.renameTeam.note}</p>
            ) : null}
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
                  {copy.reloadData}
                </button>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={saving || !name.trim()}>
              {saving ? copy.saving : copyFor.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
