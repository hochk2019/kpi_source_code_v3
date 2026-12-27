import React, { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/shared/toast";
import { createEcusMachinesApi } from "@/components/ecus-machines/ecusMachinesApi.js";
import { ECUS_MACHINES_COPY, fillMachinesCopy } from "@/components/ecus-machines/ecusMachinesCopy.js";
import SplitApplyDialog from "./dialogs/SplitApplyDialog.jsx";
import { summaryLine } from "@/components/ecus-machines/model/machineModel.js";
import OperatorReviewDialog from "@/components/declarations/operator/OperatorReviewDialog.jsx";

const copy = ECUS_MACHINES_COPY.mstPanel;
const errorText = (error) => error?.message || String(error || "");


/**
 * Khối người truyền trong panel MST (design 6.4, R4A): dòng tóm tắt 90 ngày (ẩn khi 0 hoặc lỗi),
 * công tắc chia theo người truyền (cần quyền Gán MST), gợi ý bật khi đủ ngưỡng T20, và
 * "Áp dụng cho tờ khai đã có…" khi đang bật.
 */
export default function MstOperatorSection({ mst, canEdit = false, api: apiProp = null }) {
  const api = useMemo(() => apiProp ?? createEcusMachinesApi(), [apiProp]);
  const [summary, setSummary] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reviewPreview, setReviewPreview] = useState(false);

  const load = useCallback(async () => {
    try {
      setSummary(await api.mstSummary(mst));
    } catch {
      setSummary(null);
    }
  }, [api, mst]);

  useEffect(() => {
    setSummary(null);
    if (mst) void load();
  }, [mst, load]);

  if (!summary) return null;
  const line = summaryLine(summary);
  const splitOn = summary.mode === "split";
  const suggestion = summary.suggestSplit?.suggest && !splitOn ? summary.suggestSplit : null;
  if (!line && !canEdit && !splitOn) return null;

  const toggle = async (next) => {
    setSaving(true);
    try {
      await api.putMstMode(mst, next ? "split" : "assignee");
      toast.success(fillMachinesCopy(next ? copy.switchOn : copy.switchOff, { mst }), { prefix: false });
      await load();
    } catch (error) {
      toast.error(errorText(error), { prefix: false });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="mst-operator-heading" className="mb-5" data-testid="mst-operator-section">
      <h3 id="mst-operator-heading" className="text-sm font-semibold text-ds-text-primary">
        {copy.title}
      </h3>
      {line ? <p className="mt-1 text-sm text-ds-text-secondary tabular-nums">{line}</p> : null}
      <label className="mt-2 flex items-center gap-2 text-sm text-ds-text-primary">
        <input
          type="checkbox"
          role="switch"
          aria-checked={splitOn}
          checked={splitOn}
          disabled={!canEdit || saving}
          onChange={(event) => void toggle(event.target.checked)}
          className="size-4 accent-ds-accent"
        />
        {copy.switchLabel}
      </label>
      {suggestion ? (
        <p className="mt-1 text-sm text-ds-text-secondary">
          {fillMachinesCopy(copy.suggestion, { n: suggestion.people.length, names: suggestion.people.join(", ") })}
        </p>
      ) : null}
      {splitOn && canEdit ? (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setDialogOpen(true)}>{copy.applyExisting}</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setReviewPreview(true)}>Xem trước theo ba công đoạn</Button>
        </div>
      ) : null}
      {reviewPreview ? <OperatorReviewDialog open previewMst={mst} onClose={() => setReviewPreview(false)} /> : null}
      <SplitApplyDialog
        open={dialogOpen}
        mst={mst}
        api={api}
        onClose={() => setDialogOpen(false)}
        onApplied={() => {
          setDialogOpen(false);
          void load();
        }}
      />
    </section>
  );
}
