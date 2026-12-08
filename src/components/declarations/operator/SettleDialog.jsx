import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/shared/toast";
import { useTeamTimeline } from "@/lib/useTeamTimeline.js";
import { resolveTeamMember } from "../../../../packages/domain/src/teamTimeline.js";
import { createOperatorApi } from "./operatorApi.js";
import { OPERATOR_COPY, fillOperatorCopy } from "./operatorCopy.js";
import { handoverLines } from "./operatorState.js";

const copy = OPERATOR_COPY.settle;
const CHOICES = ["actual", "keep", "clear"];
const ERROR_CLASS = "rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive";
const errorText = (error) => error?.message || String(error || "");
const numberOfKey = (key) => String(key ?? "").split("_")[0];

export default function SettleDialog({ open, keys = [], rows = [], api: apiProp, onClose, onApplied }) {
  const api = useMemo(() => apiProp ?? createOperatorApi(), [apiProp]);
  const teamTimeline = useTeamTimeline();
  // Design 4.4: tờ lệch mà người làm thực tế đang ở nhóm quản lý vào ngày tờ — tính cho họ thì mất điểm.
  const managerCount = useMemo(
    () =>
      rows.filter(
        (row) =>
          row?.operator?.state === "mismatch" &&
          row?.operator?.actualStaff &&
          resolveTeamMember(teamTimeline, row.operator.actualStaff, row.date).countOnly === true,
      ).length,
    [rows, teamTimeline],
  );
  const mismatchCount = useMemo(() => rows.filter((row) => row?.operator?.state === "mismatch").length, [rows]);
  const allManagerMismatch = mismatchCount > 0 && managerCount === mismatchCount;
  const [choice, setChoice] = useState("actual");
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);

  const runPreview = useCallback(
    async (nextChoice) => {
      const ticket = ++generation.current;
      setPreviewing(true);
      try {
        const result = await api.previewSettle({ keys, choice: nextChoice });
        if (ticket === generation.current) setPreview(result);
      } catch (err) {
        if (ticket === generation.current) {
          setPreview(null);
          setError(errorText(err));
        }
      } finally {
        if (ticket === generation.current) setPreviewing(false);
      }
    },
    [api, keys],
  );

  useEffect(() => {
    if (!open) return;
    // Design 4.4: mọi tờ lệch đều do quản lý truyền thì mặc định giữ người được gán —
    // tính cho quản lý thì các tờ này không còn điểm KPI.
    const initial = allManagerMismatch ? "keep" : "actual";
    setChoice(initial);
    setError("");
    setPreview(null);
    void runPreview(initial);
    // keys đổi khi mở lại với lựa chọn khác — xem trước lại từ đầu.
  }, [open, runPreview, allManagerMismatch]);

  const selectChoice = (nextChoice) => {
    setChoice(nextChoice);
    setError("");
    void runPreview(nextChoice);
  };

  const machineByKey = useMemo(() => new Map(rows.map((row) => [row.key, row?.operator?.transmitPc ?? ""])), [rows]);
  const handovers = useMemo(() => handoverLines(rows), [rows]);
  const willChange = Number(preview?.willChange) || 0;
  const keptParts = [
    [Number(preview?.skippedReviewed) || 0, copy.keptReviewed],
    [Number(preview?.skippedNotMismatch) || 0, copy.keptNotMismatch],
    [Number(preview?.skippedNotSettled) || 0, copy.keptNotSettled],
  ]
    .filter(([n]) => n > 0)
    .map(([n, template]) => fillOperatorCopy(template, { n }));
  const sample = Array.isArray(preview?.sample) ? preview.sample : [];

  const apply = async () => {
    setApplying(true);
    setError("");
    try {
      const changed = await api.settle({ keys, choice, expectedWillChange: willChange });
      toast.success(fillOperatorCopy(copy.done[choice], { n: changed }), { prefix: false });
      onApplied?.({ choice, changed });
    } catch (err) {
      setError(errorText(err));
      if (err?.code === "preview_stale") void runPreview(choice);
    } finally {
      setApplying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !applying) onClose?.(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">{fillOperatorCopy(copy.title, { n: keys.length })}</DialogTitle>
          <DialogDescription className="sr-only">{copy.choicesLabel}</DialogDescription>
        </DialogHeader>

        <fieldset className="flex flex-col gap-1.5" disabled={applying}>
          <legend className="sr-only">{copy.choicesLabel}</legend>
          {CHOICES.map((value) => (
            <label key={value} className="flex items-center gap-2 text-sm text-ds-text-primary">
              <input
                type="radio"
                name="settle-choice"
                value={value}
                checked={choice === value}
                onChange={() => selectChoice(value)}
                className="size-4 accent-ds-accent"
              />
              {copy.choices[value]}
            </label>
          ))}
        </fieldset>

        {choice === "actual" && managerCount > 0 ? (
          <p className="rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text" role="note" data-testid="settle-manager-note">
            {fillOperatorCopy(copy.managerNote, { n: managerCount })}
          </p>
        ) : null}

        <p className="text-sm text-ds-text-secondary" aria-live="polite" data-testid="settle-summary">
          {previewing
            ? copy.previewing
            : preview
              ? `${fillOperatorCopy(copy.summary, { n: willChange })}${keptParts.length ? fillOperatorCopy(copy.kept, { parts: keptParts.join(", ") }) : ""}`
              : ""}
        </p>
        {!previewing && preview && willChange === 0 ? <p className="text-sm text-ds-text-secondary">{copy.nothing}</p> : null}

        {sample.length ? (
          <div className="max-h-56 overflow-auto rounded-md border border-ds-border-subtle">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-ds-surface-muted">
                <tr>
                  <th className="px-2.5 py-1 text-left font-medium text-ds-text-secondary">{copy.columns.number}</th>
                  <th className="px-2.5 py-1 text-left font-medium text-ds-text-secondary">{copy.columns.people}</th>
                  <th className="px-2.5 py-1 text-left font-medium text-ds-text-secondary">{copy.columns.machine}</th>
                </tr>
              </thead>
              <tbody>
                {sample.map((change) => (
                  <tr key={change.key} className="border-t border-ds-border-subtle">
                    <td className="px-2.5 py-1 font-mono text-[13px]">{numberOfKey(change.key)}</td>
                    <td className="px-2.5 py-1">
                      {change.beforeStaff || "—"} → {change.afterStaff || "—"}
                    </td>
                    <td className="px-2.5 py-1 font-mono text-[13px]">{machineByKey.get(change.key) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {handovers.length ? (
          <div className="flex flex-col gap-1 text-sm" data-testid="settle-handover">
            <p className="font-medium text-ds-text-primary">{copy.handoverTitle}</p>
            {handovers.map((line) => (
              <p key={`${line.mst}-${line.name}`} className="text-ds-text-secondary">
                {fillOperatorCopy(copy.handoverLine, { mst: line.mst, n: line.count, name: line.name })}
                {" · "}
                <a href={line.href} className="text-ds-accent underline-offset-2 hover:underline">
                  {copy.handoverLink}
                </a>
              </p>
            ))}
          </div>
        ) : null}

        {error ? (
          <div className={ERROR_CLASS} role="alert">
            {error}
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={applying}>
            {copy.cancel}
          </Button>
          <Button type="button" onClick={() => void apply()} disabled={applying || previewing || willChange === 0}>
            {applying ? copy.applying : fillOperatorCopy(copy.apply, { n: willChange })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
