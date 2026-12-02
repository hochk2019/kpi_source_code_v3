import React from "react";

import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import RuleChangesTable from "@/components/rules-editor/RuleChangesTable.jsx";
import { RULE_CHANGES_DIALOG } from "@/components/rules-editor/rulesEditorCopy.js";

// Danh sách thay đổi từ diffRuleSets (design 7.3): dùng cho "Xem thay đổi" và so sánh lịch sử (D5).
export default function RuleChangesDialog({ open, onOpenChange, changes = [], title = RULE_CHANGES_DIALOG.title }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
        </DialogHeader>
        <RuleChangesTable changes={changes} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {RULE_CHANGES_DIALOG.close}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
