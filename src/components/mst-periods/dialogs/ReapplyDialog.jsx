import React, { useRef, useState } from "react";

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
import { createMstPeriodsApi } from "../mstPeriodsApi.js";
import { MST_PERIODS_COPY, fillCopyTemplate } from "../mstPeriodsCopy.js";

const copy = MST_PERIODS_COPY;
const errorText = (error) => error?.message || String(error || "");
const displayDate = (isoDate) => (isoDate ? String(isoDate).slice(0, 10).split("-").reverse().join("/") : "");
const EMPTY_MARK = copy.panel.periodLines.empty;

const WARNING_CLASS =
  "rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text";

function PersonValue({ value }) {
  if (!value) return <span className="text-ds-text-muted">{EMPTY_MARK}</span>;
  return <span>{value}</span>;
}

/**
 * Dialog áp dụng lại giai đoạn cho tờ khai (R5, design 6.2/6.4). Mở với preview đã có từ nơi gọi;
 * xác nhận gửi `expectedWillChange` đúng bằng số của preview đang hiện. Khi máy chủ trả 409
 * `reapply_stale`, dialog tự xem trước lại và người dùng xác nhận trên số liệu mới.
 */
export default function ReapplyDialog({ open, msts = [], preview, onClose, onApplied }) {
  const apiRef = useRef(null);
  if (apiRef.current === null) apiRef.current = createMstPeriodsApi();

  const [refreshedPreview, setRefreshedPreview] = useState(null);
  const [stale, setStale] = useState(false);
  const [applying, setApplying] = useState(false);

  const current = refreshedPreview ?? preview ?? {};
  const willChange = Number(current.willChange) || 0;
  const samples = Array.isArray(current.samples) ? current.samples : [];
  const skippedReviewed = Number(current.skippedReviewed) || 0;
  const skippedManual = Number(current.skippedManual) || 0;
  const skippedNoAssignee = Number(current.skippedNoAssignee) || 0;
  const hasSkipped = skippedReviewed + skippedManual + skippedNoAssignee > 0;

  const leadText =
    willChange > 0 ? fillCopyTemplate(copy.reapply.willChange, { n: willChange }) : copy.reapply.nothingToDo;

  const handleApply = async () => {
    if (applying || willChange <= 0) return;
    setApplying(true);
    try {
      const result = await apiRef.current.applyReapply({ msts, expectedWillChange: willChange });
      const changed = Number(result?.changed) || 0;
      toast.success(fillCopyTemplate(copy.reapply.toast, { n: changed }), { prefix: false });
      await onApplied?.();
      onClose?.();
    } catch (error) {
      if (error?.code === "reapply_stale") {
        try {
          const fresh = await apiRef.current.previewReapply({ msts });
          setRefreshedPreview(fresh);
          setStale(true);
        } catch (previewError) {
          toast.error(errorText(previewError), { prefix: false });
        }
      } else {
        toast.error(errorText(error), { prefix: false });
      }
    } finally {
      setApplying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary shadow-[var(--ds-shadow-lg)] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{copy.reapply.title}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-primary">{leadText}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {hasSkipped ? (
            <p className="text-sm text-ds-text-secondary">
              {fillCopyTemplate(copy.reapply.skipped, {
                a: skippedReviewed,
                b: skippedManual,
                c: skippedNoAssignee,
              })}
            </p>
          ) : null}

          {stale ? (
            <div className={WARNING_CLASS} role="alert">
              {copy.reapply.stale}
            </div>
          ) : null}

          {samples.length > 0 ? (
            <div className="max-h-72 overflow-y-auto overscroll-contain rounded-md border border-ds-border-subtle bg-ds-surface-card">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">
                      {copy.reapply.columns.declaration}
                    </th>
                    <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">
                      {copy.reapply.columns.date}
                    </th>
                    <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">
                      {copy.reapply.columns.current}
                    </th>
                    <th className="border-b border-ds-border-subtle px-2.5 py-1 text-left font-medium text-ds-text-secondary whitespace-nowrap">
                      {copy.reapply.columns.next}
                    </th>
                  </tr>
                </thead>
                <tbody className="[&>tr:last-child>td]:border-b-0">
                  {samples.map((sample, index) => (
                    <tr key={`${sample.so_tk}-${index}`}>
                      <td className="border-b border-ds-border-subtle px-2.5 py-1 whitespace-nowrap tabular-nums">
                        {sample.so_tk}
                      </td>
                      <td className="border-b border-ds-border-subtle px-2.5 py-1 whitespace-nowrap tabular-nums">
                        {displayDate(sample.date)}
                      </td>
                      <td className="border-b border-ds-border-subtle px-2.5 py-1">
                        <PersonValue value={sample.currentStaff} />
                      </td>
                      <td className="border-b border-ds-border-subtle px-2.5 py-1">
                        <PersonValue value={sample.nextStaff} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onClose?.()} disabled={applying}>
            {copy.reapply.keep}
          </Button>
          {willChange > 0 ? (
            <Button type="button" onClick={handleApply} disabled={applying}>
              {applying ? copy.reapply.applying : fillCopyTemplate(copy.reapply.apply, { n: willChange })}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
