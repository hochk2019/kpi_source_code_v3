import React, { useMemo, useRef, useState } from "react";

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
import { periodKey, rangeText, reapplyScopeOfPeriod, sortPeriodsNewestFirst } from "../model/periodDisplay.js";

const copy = MST_PERIODS_COPY;
const errorText = (error) => error?.message || String(error || "");
const displayDate = (isoDate) => (isoDate ? String(isoDate).slice(0, 10).split("-").reverse().join("/") : "");
const EMPTY_MARK = copy.panel.periodLines.empty;

const WARNING_CLASS =
  "rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text";
const FIELD_LABEL_CLASS = "text-sm font-medium text-ds-text-primary";
const SELECT_CLASS =
  "h-9 w-full rounded-md border border-ds-border-strong bg-ds-surface-card px-2 text-sm text-ds-text-primary";

const cleanScope = (scope) => {
  const cleaned = {};
  if (scope?.from) cleaned.from = String(scope.from).slice(0, 10);
  if (scope?.to) cleaned.to = String(scope.to).slice(0, 10);
  return cleaned;
};

function PersonValue({ value }) {
  if (!value) return <span className="text-ds-text-muted">{EMPTY_MARK}</span>;
  return <span>{value}</span>;
}

/**
 * Dialog áp dụng lại giai đoạn cho tờ khai (R5, design 6.2/6.4). Mở với preview đã có từ nơi gọi;
 * xác nhận gửi `expectedWillChange` đúng bằng số của preview đang hiện. Khi máy chủ trả 409
 * `reapply_stale`, dialog tự xem trước lại và người dùng xác nhận trên số liệu mới.
 */
export default function ReapplyDialog({
  open,
  msts = [],
  preview,
  scope = null,
  periods = null,
  selectedPeriodKey = "",
  onClose,
  onApplied,
}) {
  const apiRef = useRef(null);
  if (apiRef.current === null) apiRef.current = createMstPeriodsApi();

  const orderedPeriods = useMemo(() => sortPeriodsNewestFirst(periods), [periods]);
  const initialPeriodKey = selectedPeriodKey || (orderedPeriods[0] ? periodKey(orderedPeriods[0]) : "");
  const [selectedKey, setSelectedKey] = useState(initialPeriodKey);
  const [activeScope, setActiveScope] = useState(() => cleanScope(scope));
  const [refreshedPreview, setRefreshedPreview] = useState(null);
  const [stale, setStale] = useState(false);
  const [applying, setApplying] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [includeManual, setIncludeManual] = useState(false);
  const showPeriodSelector = orderedPeriods.length > 1;

  const current = refreshedPreview ?? preview ?? {};
  const willChange = Number(current.willChange) || 0;
  const samples = Array.isArray(current.samples) ? current.samples : [];
  const skippedReviewed = Number(current.skippedReviewed) || 0;
  const skippedManual = Number(current.skippedManual) || 0;
  const skippedNoAssignee = Number(current.skippedNoAssignee) || 0;
  const skippedOperatorDecision = Number(current.skippedOperatorDecision) || 0;
  const hasSkipped = skippedReviewed + skippedManual + skippedNoAssignee + skippedOperatorDecision > 0;
  // Số tờ đã sửa tay trong phạm vi: đang bị bỏ qua hoặc đang được ghi đè theo ô chọn.
  const manualCount = skippedManual + (Number(current.manualOverridden) || 0);
  const manualOption = includeManual ? { includeManual: true } : {};

  let leadText = copy.reapply.nothingToDo;
  if (willChange > 0) leadText = fillCopyTemplate(copy.reapply.willChange, { n: willChange });
  else if (hasSkipped) leadText = copy.reapply.nothingChanged;

  const handlePeriodChange = async (event) => {
    const nextKey = event.target.value;
    const period = orderedPeriods.find((item) => periodKey(item) === nextKey);
    if (!period || previewing || applying) return;
    const previousKey = selectedKey;
    const nextScope = reapplyScopeOfPeriod(period);
    setSelectedKey(nextKey);
    setPreviewing(true);
    try {
      const fresh = await apiRef.current.previewReapply({ msts, ...nextScope, ...manualOption });
      setRefreshedPreview(fresh);
      setActiveScope(nextScope);
      setStale(false);
    } catch (error) {
      setSelectedKey(previousKey);
      toast.error(errorText(error), { prefix: false });
    } finally {
      setPreviewing(false);
    }
  };

  // Ô chọn chỉ đổi trạng thái sau khi xem trước lại thành công, để số trên nút luôn khớp máy chủ.
  const handleToggleManual = async (event) => {
    const next = event.target.checked;
    if (previewing || applying) return;
    setPreviewing(true);
    try {
      const fresh = await apiRef.current.previewReapply({
        msts,
        ...activeScope,
        ...(next ? { includeManual: true } : {}),
      });
      setRefreshedPreview(fresh);
      setIncludeManual(next);
      setStale(false);
    } catch (error) {
      toast.error(errorText(error), { prefix: false });
    } finally {
      setPreviewing(false);
    }
  };

  const handleApply = async () => {
    if (applying || previewing || willChange <= 0) return;
    setApplying(true);
    try {
      const result = await apiRef.current.applyReapply({
        msts,
        ...activeScope,
        ...manualOption,
        expectedWillChange: willChange,
        expectedChangeFingerprint: preview?.changeFingerprint,
      });
      const changed = Number(result?.changed) || 0;
      toast.success(fillCopyTemplate(copy.reapply.toast, { n: changed }), { prefix: false });
      await onApplied?.();
      onClose?.();
    } catch (error) {
      if (error?.code === "reapply_stale") {
        try {
          const fresh = await apiRef.current.previewReapply({ msts, ...activeScope, ...manualOption });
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
          {showPeriodSelector ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reapply-period" className={FIELD_LABEL_CLASS}>
                {copy.reapply.periodLabel}
              </label>
              <select
                id="reapply-period"
                className={SELECT_CLASS}
                value={selectedKey}
                disabled={previewing || applying}
                onChange={(event) => void handlePeriodChange(event)}
              >
                {orderedPeriods.map((period) => {
                  const key = periodKey(period);
                  return (
                    <option key={key} value={key}>
                      {rangeText(period)}
                    </option>
                  );
                })}
              </select>
            </div>
          ) : null}

          {previewing ? <p className="text-sm text-ds-text-secondary">{copy.loading}</p> : null}

          {hasSkipped ? (
            <p className="text-sm text-ds-text-secondary">
              {fillCopyTemplate(skippedOperatorDecision > 0 ? copy.reapply.skippedWithOperator : copy.reapply.skipped, {
                a: skippedReviewed,
                b: skippedManual,
                c: skippedNoAssignee,
                d: skippedOperatorDecision,
              })}
            </p>
          ) : null}

          {manualCount > 0 ? (
            <div className="flex flex-col gap-0.5">
              <label htmlFor="reapply-include-manual" className="flex items-center gap-2 text-sm text-ds-text-primary">
                <input
                  id="reapply-include-manual"
                  type="checkbox"
                  checked={includeManual}
                  disabled={previewing || applying}
                  onChange={(event) => void handleToggleManual(event)}
                  className="size-4 accent-ds-accent"
                />
                {fillCopyTemplate(copy.reapply.overrideManual, { n: manualCount })}
              </label>
              <p className="pl-6 text-sm text-ds-text-secondary">{copy.reapply.overrideManualHint}</p>
            </div>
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
                        {sample.editedByHand ? (
                          <span className="ml-1.5 text-ds-text-secondary">({copy.reapply.editedByHand})</span>
                        ) : null}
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
            <Button type="button" onClick={handleApply} disabled={applying || previewing}>
              {applying ? copy.reapply.applying : fillCopyTemplate(copy.reapply.apply, { n: willChange })}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
