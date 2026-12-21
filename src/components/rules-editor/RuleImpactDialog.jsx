import React from "react";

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

function PreviewLine({ preview, applyFrom }) {
  if (preview?.status === "ready" && preview.data?.summary) {
    return <p className="text-sm text-ds-text-primary">{buildReconcilePreviewText(preview.data.summary, applyFrom)}</p>;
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

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{RULE_IMPACT_DIALOG.title}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{RULE_IMPACT_DIALOG.description}</DialogDescription>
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
          <p className="text-sm text-ds-text-secondary">{RULE_IMPACT_DIALOG.noRows}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <ImpactTable caption={RULE_IMPACT_DIALOG.byStaff} firstColumn={RULE_IMPACT_DIALOG.colName} rows={byStaff} nameOf={(row) => row.name} />
            <ImpactTable caption={RULE_IMPACT_DIALOG.byTeam} firstColumn={RULE_IMPACT_DIALOG.colTeam} rows={byTeam} nameOf={(row) => row.team} />
          </div>
        )}

        {preview && preview.status !== "idle" ? <PreviewLine preview={preview} applyFrom={applyFrom} /> : null}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {RULE_IMPACT_DIALOG.back}
          </Button>
          <Button onClick={onConfirm} disabled={saving || !dateValid}>
            {confirmLabel || RULE_IMPACT_DIALOG.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
