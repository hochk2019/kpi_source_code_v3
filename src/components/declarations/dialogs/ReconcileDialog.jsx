import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createLicenseReconcileApi } from "@/components/dataImporter/reconcile/licenseReconcileApi.js";
import { fillReconcileCopy, RECONCILE_COPY } from "@/components/dataImporter/reconcile/reconcileCopy.js";
import { toast } from "@/shared/toast";
import LicensePreviewCodes from "../LicensePreviewCodes.jsx";

const COPY = RECONCILE_COPY.dialog;

const WARNING_CLASS =
  "rounded-md border border-ds-warning/40 bg-ds-warning-soft px-3 py-2 text-sm text-ds-warning-text";
const ERROR_CLASS =
  "rounded-md border border-ds-destructive/40 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive-text";

function formatViDate(value) {
  const text = String(value || "").trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return text || COPY.emptyMark;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function joinCodes(codes) {
  return Array.isArray(codes) && codes.length ? codes.join("/") : COPY.emptyMark;
}

const points = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

function pointChange({ before, after, delta }) {
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return points.format(before) + " → " + points.format(after) + " điểm (" + sign + points.format(Math.abs(delta)) + ")";
}

function LicenseImpact({ impact }) {
  if (!impact) return null;
  const groups = [["Nhân viên", impact.byStaff], ["Tổ", impact.byTeam]].filter(([, rows]) => rows?.length);
  return (
    <section aria-label="Điểm giấy phép dự kiến" className="rounded-md bg-ds-surface-muted px-3 py-2 text-sm">
      <div className="flex flex-wrap justify-between gap-1">
        <span>Điểm giấy phép của các tờ được đối chiếu</span>
        <strong className="tabular-nums">{pointChange(impact)}</strong>
      </div>
      {impact.pending > 0 && <p className="mt-1 text-ds-warning-text">{impact.pending} tờ có mã chờ xác nhận bên thuê.</p>}
      {groups.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer rounded py-1 font-medium focus-visible:outline-2 focus-visible:outline-ds-accent-ring">
            Theo nhân viên và tổ
          </summary>
          {groups.map(([label, rows]) => (
            <div key={label} className="mt-1 border-t border-ds-border-subtle py-1">
              <h4 className="font-semibold">{label}</h4>
              <dl>
                {rows.map(item => (
                  <div key={item.name} className="flex flex-wrap justify-between gap-x-2 py-0.5">
                    <dt>{item.name}</dt>
                    <dd className="tabular-nums">{pointChange(item)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

/**
 * Dialog "Đối chiếu giấy phép" cho các tờ khai đã chọn (design 7.6) — cùng flow với dialog
 * đối chiếu theo kỳ của danh sách cũ (src/components/dataImporter/reconcile/ReconcileDialog.jsx)
 * nhưng phạm vi là danh sách keys thay vì khoảng ngày: mở ra là xem trước, tick "đã sửa tay"
 * thì xem trước lại, áp dụng gửi expectedWillChange khớp đúng lượt xem trước đang hiện; 409
 * preview_stale hiện câu máy chủ, tự xem trước lại và vẫn mở.
 */
export default function ReconcileDialog({ open, keys = [], onClose, onApplied, api: apiProp }) {
  const fallbackApi = useMemo(() => createLicenseReconcileApi(), []);
  const api = apiProp || fallbackApi;
  const [phase, setPhase] = useState("previewing");
  const [preview, setPreview] = useState(null);
  const [includeManual, setIncludeManual] = useState(false);
  const [manualCount, setManualCount] = useState(0);
  const [notice, setNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const runRef = useRef(0);

  const keysKey = keys.join("|");

  const runPreview = useCallback(
    async (nextIncludeManual) => {
      const runId = ++runRef.current;
      setPhase("previewing");
      setErrorMessage("");
      try {
        const result = await api.previewReconcile({
          keys,
          ...(nextIncludeManual ? { includeManual: true } : {}),
        });
        if (runRef.current !== runId) return;
        setPreview(result);
        if (!nextIncludeManual) setManualCount(Number(result?.summary?.skippedManual) || 0);
        setIncludeManual(Boolean(nextIncludeManual));
        setPhase("ready");
      } catch (error) {
        if (runRef.current !== runId) return;
        setErrorMessage(error?.message || "");
        setPhase("error");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keys theo keysKey là đủ
    [api, keysKey],
  );

  useEffect(() => {
    if (!open) return;
    setNotice("");
    setPreview(null);
    setIncludeManual(false);
    runPreview(false);
  }, [open, runPreview]);

  const summary = preview?.summary || null;
  const willChange = Number(preview?.willChange) || 0;
  const stamped = Number(summary?.stamped) || 0;
  const nothingToDo = phase === "ready" && willChange === 0 && stamped === 0;
  const applyCount = willChange > 0 ? willChange : stamped;
  const skippedManual = Number(summary?.skippedManual) || 0;
  const skippedBeforeApplyFrom = Number(summary?.skippedBeforeApplyFrom) || 0;
  const sampleRows = Array.isArray(preview?.sample) ? preview.sample : [];
  const othersCount = Math.max(0, willChange - sampleRows.length);
  const busy = phase === "applying";

  const closeDialog = () => {
    if (busy) return;
    setNotice("");
    onClose?.();
  };

  const handleToggleManual = () => {
    if (phase !== "ready" || nothingToDo) return;
    runPreview(!includeManual);
  };

  const handleApply = async () => {
    if (phase !== "ready" || nothingToDo) return;
    setNotice("");
    setPhase("applying");
    try {
      const result = await api.applyReconcile({
        keys,
        expectedWillChange: willChange,
        previewToken: preview.previewToken,
        ...(includeManual ? { includeManual: true } : {}),
      });
      const applied = result?.summary || {};
      if (Number(applied.changed) > 0) {
        toast.success(fillReconcileCopy(COPY.toastChanged, { n: applied.changed }), { prefix: false });
      } else if (Number(applied.stamped) > 0) {
        toast.success(fillReconcileCopy(COPY.toastStampedOnly, { n: applied.stamped }), { prefix: false });
      }
      await onApplied?.();
      onClose?.();
    } catch (error) {
      if (error?.status === 409 && error?.code === "preview_stale") {
        setNotice(error?.message || "");
        runPreview(false);
        return;
      }
      setErrorMessage(error?.message || "");
      setPhase("error");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? closeDialog() : null)}>
      <DialogContent className="max-h-[90dvh] max-w-3xl grid-rows-[auto_minmax(0,1fr)_auto]" aria-label={COPY.title}>
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{COPY.title}</DialogTitle>
          {summary ? (
            <DialogDescription className="text-sm text-ds-text-primary">
              {fillReconcileCopy(COPY.keysLine, {
                n: keys.length,
                rule: summary.ruleSetName || COPY.emptyMark,
              })}
            </DialogDescription>
          ) : null}
        </DialogHeader>

        <div className="grid min-w-0 content-start gap-3 overflow-y-auto">
          {notice ? <div className={WARNING_CLASS}>{notice}</div> : null}

          {phase === "previewing" ? (
            <p className="text-sm text-ds-text-secondary">{COPY.loadingPreview}</p>
          ) : null}
          {phase === "applying" ? (
            <p className="text-sm text-ds-text-secondary">{COPY.applying}</p>
          ) : null}

          {phase === "error" ? (
            <div className="flex flex-col gap-3">
              <div className={ERROR_CLASS}>{errorMessage}</div>
              <div>
                <Button type="button" variant="outline" onClick={() => runPreview(includeManual)}>
                  {COPY.retry}
                </Button>
              </div>
            </div>
          ) : null}

          {phase === "ready" && nothingToDo ? (
            <p className="text-sm text-ds-text-secondary">{COPY.nothingToDo}</p>
          ) : null}

          {phase === "ready" && summary ? (
            <>
              <p className="text-sm font-medium text-ds-text-primary">
                {fillReconcileCopy(COPY.changeLine, {
                  changed: willChange,
                  current: Number(summary.alreadyCurrent || 0) + stamped,
                })}
              </p>
              <p className="text-sm text-ds-text-secondary">
                {fillReconcileCopy(COPY.keepLine, {
                  reviewed: summary.skippedReviewed || 0,
                  manual: skippedManual,
                  noSource: summary.skippedNoSource || 0,
                })}
                {skippedBeforeApplyFrom > 0
                  ? fillReconcileCopy(COPY.keepLineFrozen, { frozen: skippedBeforeApplyFrom })
                  : ""}
              </p>
              <LicenseImpact impact={summary.licenseImpact} />
              {!nothingToDo && manualCount > 0 ? (
                <label htmlFor="decl-reconcile-include-manual" className="flex items-center gap-2 text-sm text-ds-text-primary">
                  <input
                    id="decl-reconcile-include-manual"
                    type="checkbox"
                    checked={includeManual}
                    disabled={busy}
                    onChange={handleToggleManual}
                    className="size-4 accent-ds-accent"
                  />
                  {fillReconcileCopy(COPY.includeManual, { n: manualCount })}
                </label>
              ) : null}
              {sampleRows.length ? (
                <div className="overflow-auto rounded-md border border-ds-border-subtle">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-ds-text-secondary">
                        <th className="px-2 py-1 text-left font-medium">{COPY.colDeclaration}</th>
                        <th className="px-2 py-1 text-left font-medium">{COPY.colExcluded}</th>
                        <th className="px-2 py-1 text-left font-medium">{COPY.colCount}</th>
                        <th className="px-2 py-1 text-right font-medium">Điểm giấy phép</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sampleRows.map((row) => (
                        <tr key={row.key || row.id} className="border-t border-ds-border-subtle">
                          <td className="px-2 py-1">{row.declaration_no}
                            <span className="block text-xs text-ds-text-secondary">{formatViDate(row.declared_at)}</span>
                          </td>
                          <td className="px-2 py-1">
                            {joinCodes(row.beforeExcluded)} → {joinCodes(row.afterExcluded)}
                            <LicensePreviewCodes item={row} />
                          </td>
                          <td className="px-2 py-1">
                            {row.beforeCount} → {row.afterCount}
                          </td>
                          <td className="px-2 py-1 text-right whitespace-nowrap tabular-nums">
                            {row.beforePoints != null && row.afterPoints != null
                              ? points.format(row.beforePoints) + " → " + points.format(row.afterPoints) : COPY.emptyMark}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {othersCount > 0 ? (
                    <p className="px-2 py-1 text-xs text-ds-text-muted">
                      {fillReconcileCopy(COPY.andOthers, { n: othersCount })}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {phase === "ready" ? (
          <DialogFooter>
            {nothingToDo ? (
              <Button type="button" variant="ghost" onClick={closeDialog}>
                {COPY.close}
              </Button>
            ) : (
              <>
                <Button type="button" variant="ghost" disabled={busy} onClick={closeDialog}>
                  {COPY.cancel}
                </Button>
                <Button type="button" disabled={busy} onClick={handleApply}>
                  {busy ? COPY.applying : fillReconcileCopy(COPY.apply, { n: applyCount })}
                </Button>
              </>
            )}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
