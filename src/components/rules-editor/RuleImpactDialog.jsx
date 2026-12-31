import React, { useState } from "react";

import { Button } from "@/components/ui/button.tsx";
import { DateInput } from "@/components/ui/date-input.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import {
  buildReconcilePreviewError,
  buildReconcilePreviewText,
} from "@/components/rules-editor/model/ruleSaveMessage.js";
import {
  RULE_IMPACT_DIALOG,
  formatRuleDiff,
  formatRuleNumber,
} from "@/components/rules-editor/rulesEditorCopy.js";

function ImpactTable({ caption, firstColumn, rows, nameOf }) {
  return (
    <table aria-label={caption} className="w-full border-collapse text-sm">
      <caption className="pb-1 text-left text-xs font-medium text-ds-text-secondary">{caption}</caption>
      <thead>
        <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-secondary">
          <th className="py-1.5 pr-2 font-medium">{firstColumn}</th>
          <th className="py-1.5 pr-2 text-right font-medium">{RULE_IMPACT_DIALOG.colCount}</th>
          <th className="py-1.5 pr-2 text-right font-medium">{RULE_IMPACT_DIALOG.colBefore}</th>
          <th className="py-1.5 pr-2 text-right font-medium">{RULE_IMPACT_DIALOG.colAfter}</th>
          <th className="py-1.5 text-right font-medium">{RULE_IMPACT_DIALOG.colDiff}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={nameOf(row)} className="border-b border-ds-border-subtle">
            <td className="py-1.5 pr-2 text-ds-text-primary">{nameOf(row)}</td>
            <td className="py-1.5 pr-2 text-right tabular-nums">{row.count}</td>
            <td className="py-1.5 pr-2 text-right tabular-nums">{formatRuleNumber(row.before)}</td>
            <td className="py-1.5 pr-2 text-right tabular-nums">{formatRuleNumber(row.after)}</td>
            <td className="py-1.5 text-right font-medium tabular-nums">{formatRuleDiff(row.diff)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LicenseImpact({ data }) {
  const details = data.summary.licenseImpact;
  if (!details) return null;
  return (
    <section aria-label="Tác động đến điểm giấy phép" className="space-y-3 rounded-md border border-ds-border-subtle p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Điểm giấy phép</h3>
        <strong className="tabular-nums">{formatRuleNumber(details.before)} → {formatRuleNumber(details.after)} ({formatRuleDiff(details.delta)})</strong>
      </div>
      {details.pending > 0 && <p className="text-ds-warning-text">{details.pending} tờ cần xác nhận bên thuê. Mã chờ xác nhận chưa được cộng điểm.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {[["Theo nhân viên",details.byStaff],["Theo tổ",details.byTeam]].map(([title,rows]) =>
          rows?.length ? <div key={title} className="max-h-48 overflow-auto">
            <table aria-label={"Điểm giấy phép · " + title} className="w-full text-right tabular-nums">
              <thead className="sticky top-0 bg-ds-surface-muted text-xs text-ds-text-secondary">
                <tr><th className="text-left">{title}</th><th>Trước</th><th>Sau</th><th>Chênh</th></tr>
              </thead>
              <tbody>{rows.map(row => <tr key={row.name} className="border-b border-ds-border-subtle">
                <td className="py-1 text-left">{row.name}</td>
                <td>{formatRuleNumber(row.before)}</td><td>{formatRuleNumber(row.after)}</td><td>{formatRuleDiff(row.delta)}</td>
              </tr>)}</tbody>
            </table>
          </div> : null)}
      </div>
      {data.sample?.length > 0 && <details>
        <summary className="cursor-pointer font-medium text-ds-accent-strong">Xem {data.sample.length} tờ thay đổi</summary>
        <div className="max-h-52 overflow-auto">
          <table aria-label="Các tờ khai thay đổi" className="w-full text-left [&_td]:p-1.5 [&_th]:p-1.5">
            <thead className="sticky top-0 bg-ds-surface-muted text-xs text-ds-text-secondary">
              <tr><th>Tờ khai · MST</th><th>Phụ trách</th><th>Mã được tính</th><th>Chờ xác nhận</th><th>Điểm giấy phép</th></tr>
            </thead>
            <tbody>{data.sample.map(row => <tr key={row.key || row.declaration_no} className="border-b border-ds-border-subtle">
              <td>{row.declarationNo || row.declaration_no}<div className="text-ds-text-secondary">{row.taxCode}</div></td>
              <td>{row.staff}<div className="text-ds-text-secondary">{row.team}</div></td>
              <td>{row.includedCodes?.join(", ") || "—"}</td><td>{row.pendingCodes?.join(", ") || "—"}</td>
              <td>{formatRuleNumber(row.beforePoints)} → {formatRuleNumber(row.afterPoints)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>}
    </section>
  );
}

function PreviewLine({ preview, applyFrom }) {
  if (preview?.status === "ready" && preview.data?.summary) {
    return <>
      <p className="text-sm text-ds-text-primary">{buildReconcilePreviewText(preview.data.summary, applyFrom)}</p>
      <LicenseImpact data={preview.data} />
    </>;
  }
  if (preview?.status === "error") {
    return <p className="text-sm text-ds-warning-text">{buildReconcilePreviewError(preview.error)}</p>;
  }
  return <p className="text-sm text-ds-text-secondary">{RULE_IMPACT_DIALOG.previewLoading}</p>;
}

// Hộp thoại trước khi lưu bộ đang áp dụng (design 7.4, R6.4 + design 6.2 spec kpi-date-effective-scoring):
// tác động KPI theo nhân viên/tổ + xem trước đối chiếu của máy chủ + ô "Áp dụng từ ngày" và cảnh báo theo lịch.
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function RuleImpactDialog({
  open,
  saving,
  impact,
  preview,
  requiresHistoryApproval = false,
  previewPending = false,
  applyFrom,
  effectiveFrom,
  warnings = [],
  confirmLabel,
  onEffectiveFromChange,
  onClose,
  onConfirm,
}) {
  const byStaff = impact?.byStaff || [];
  const byTeam = impact?.byTeam || [];
  const dateValid = YMD_RE.test(String(effectiveFrom || ""));
  const [approved, setApproved] = useState(null);
  const token = preview?.status === "ready" && preview.data?.summary && !preview.data.summary.failed ? preview.data.historyToken : null;
  const approvedPreview = Boolean(token && approved?.preview === preview && approved?.effectiveFrom === effectiveFrom);
  const accept = () => requiresHistoryApproval ? onConfirm({ confirmLicenseHistory: true, historyToken: token }) : onConfirm();

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{RULE_IMPACT_DIALOG.title}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">So sánh KPI theo ngày khai trước và sau khi áp dụng bộ quy tắc.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="rule-impact-effective-from" className="text-sm font-medium text-ds-text-primary">
            {RULE_IMPACT_DIALOG.dateLabel}
          </label>
          <DateInput
            id="rule-impact-effective-from"
            value={effectiveFrom || ""}
            onChange={(event) => onEffectiveFromChange?.(event.target.value)}
            className="h-9 w-44 rounded-ds-md border-ds-border-subtle bg-ds-surface-card text-sm text-ds-text-primary"
          />
        </div>

        {(warnings || []).map((warning) => (
          <p key={warning} className="text-sm text-ds-warning-text">{warning}</p>
        ))}

        {byStaff.length === 0 ? (
          <p className="text-sm text-ds-text-secondary">{previewPending ? "Đang kiểm tra tác động đến KPI…" : "Không có số liệu KPI theo nhân viên để so sánh."}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <ImpactTable caption={RULE_IMPACT_DIALOG.byStaff} firstColumn={RULE_IMPACT_DIALOG.colName} rows={byStaff} nameOf={(row) => row.name} />
            <ImpactTable caption={RULE_IMPACT_DIALOG.byTeam} firstColumn={RULE_IMPACT_DIALOG.colTeam} rows={byTeam} nameOf={(row) => row.team} />
          </div>
        )}

        {preview && preview.status !== "idle" ? <PreviewLine preview={preview} applyFrom={applyFrom} /> : null}

        {requiresHistoryApproval && <label className="flex items-start gap-2 rounded-md bg-ds-warning-soft p-3 text-sm text-ds-warning-text">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={approvedPreview} disabled={previewPending || !token}
            onChange={e => setApproved(e.target.checked ? { preview, effectiveFrom } : null)} />
          Tôi đã kiểm tra chênh lệch KPI và đồng ý áp dụng cho các tờ khai cũ từ ngày đã chọn.
        </label>}
        {requiresHistoryApproval && preview?.status === "ready" && !token &&
          <p role="alert" className="text-sm text-ds-warning-text">Thiếu xác nhận từ máy chủ. Vui lòng quay lại và xem trước lần nữa.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {RULE_IMPACT_DIALOG.back}
          </Button>
          <Button onClick={accept} disabled={saving || !dateValid || previewPending || (requiresHistoryApproval && !approvedPreview)}>
            {confirmLabel || RULE_IMPACT_DIALOG.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
