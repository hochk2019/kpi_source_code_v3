import React, { useEffect, useId, useState } from "react";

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
import { toast } from "@/shared/toast";
import { ECUS_MACHINES_COPY, fillMachinesCopy } from "@/components/ecus-machines/ecusMachinesCopy.js";

const copy = ECUS_MACHINES_COPY.splitDialog;
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const errorText = (error) => error?.message || String(error || "");

/**
 * "Áp dụng cho tờ khai đã có…" của MST chia theo người truyền (design 6.4): khoảng ngày tuỳ chọn,
 * xem trước, áp dụng chỉ bằng nút chính với số đã xem trước; 409 thì xem trước lại.
 */
export default function SplitApplyDialog({ open, mst, api, onClose, onApplied }) {
  const fromId = useId();
  const toId = useId();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const runPreview = async (range = { from, to }, { keepError = false } = {}) => {
    setBusy("preview");
    if (!keepError) setError("");
    try {
      setPreview(await api.previewSplit({ mst, from: range.from, to: range.to }));
    } catch (err) {
      setPreview(null);
      setError(errorText(err));
    } finally {
      setBusy("");
    }
  };

  useEffect(() => {
    if (!open) return;
    setFrom("");
    setTo("");
    setPreview(null);
    setError("");
    void runPreview({ from: "", to: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mst]);

  const willChange = Number(preview?.willChange) || 0;

  const apply = async () => {
    setBusy("apply");
    setError("");
    try {
      const body = await api.applySplit({ mst, from, to, expectedWillChange: willChange });
      const changed = Number(body?.changed) || 0;
      toast.success(fillMachinesCopy(copy.done, { n: changed }), { prefix: false });
      onApplied?.(changed);
    } catch (err) {
      setError(errorText(err));
      if (err?.code === "preview_stale") void runPreview({ from, to }, { keepError: true });
    } finally {
      setBusy("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose?.(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">{fillMachinesCopy(copy.title, { mst })}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{copy.rangeHint}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={fromId} className="text-sm font-medium">{copy.from}</label>
            <Input id={fromId} type="date" name="splitFrom" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-44" disabled={Boolean(busy)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={toId} className="text-sm font-medium">{copy.to}</label>
            <Input id={toId} type="date" name="splitTo" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-44" disabled={Boolean(busy)} />
          </div>
          <Button type="button" variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => void runPreview()}>
            {busy === "preview" ? copy.previewing : copy.preview}
          </Button>
        </div>
        <p className="text-sm text-ds-text-secondary" aria-live="polite" data-testid="split-summary">
          {preview
            ? fillMachinesCopy(copy.summary, {
                n: willChange,
                a: Number(preview.skippedReviewed) || 0,
                b: (Number(preview.skippedKeep) || 0) + (Number(preview.skippedManual) || 0),
                c: Number(preview.skippedUnresolved) || 0,
              }) +
              ((Number(preview.skippedManager) || 0) > 0 ? fillMachinesCopy(copy.summaryManager, { m: Number(preview.skippedManager) }) : "")
            : ""}
        </p>
        {error ? <div className={ERROR_CLASS} role="alert">{error}</div> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={Boolean(busy)}>
            {copy.cancel}
          </Button>
          <Button type="button" onClick={() => void apply()} disabled={Boolean(busy) || willChange === 0}>
            {busy === "apply" ? copy.applying : fillMachinesCopy(copy.apply, { n: willChange })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
