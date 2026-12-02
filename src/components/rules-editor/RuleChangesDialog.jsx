import React from "react";

import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { RULE_CHANGES_DIALOG } from "@/components/rules-editor/rulesEditorCopy.js";

// Danh sách thay đổi từ diffRuleSets (design 7.3): dùng cho "Xem thay đổi" và so sánh lịch sử (D5).
export default function RuleChangesDialog({ open, onOpenChange, changes = [], title = RULE_CHANGES_DIALOG.title }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
        </DialogHeader>
        {changes.length === 0 ? (
          <p className="text-sm text-ds-text-secondary">{RULE_CHANGES_DIALOG.empty}</p>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-secondary">
                <th className="py-2 pr-3 font-medium">{RULE_CHANGES_DIALOG.colField}</th>
                <th className="py-2 pr-3 font-medium">{RULE_CHANGES_DIALOG.colBefore}</th>
                <th className="py-2 font-medium">{RULE_CHANGES_DIALOG.colAfter}</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((change) => (
                <tr key={change.path} className="border-b border-ds-border-subtle align-top">
                  <td className="py-2 pr-3 text-ds-text-primary">{change.label}</td>
                  <td className="py-2 pr-3 text-ds-text-secondary">{change.before || "—"}</td>
                  <td className="py-2 text-ds-text-primary">{change.after || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {RULE_CHANGES_DIALOG.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
