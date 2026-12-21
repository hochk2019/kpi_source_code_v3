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
import { RULE_EFFECTIVE_DATE_DIALOG as COPY } from "@/components/rules-editor/rulesEditorCopy.js";
import { vietnamYmd } from "../../../packages/domain/src/ruleTimeline.js";

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

// Hộp thoại hỏi "Áp dụng từ ngày" cho các lệnh ghi của bộ đang áp dụng không qua hộp thoại tác động
// (design 6.3 spec kpi-date-effective-scoring): khôi phục phiên bản, nhập JSON vào bộ đang áp dụng,
// khôi phục toàn bộ. Ngày mặc định hôm nay theo giờ Việt, đặt lại mỗi lần mở; xác nhận trả về yyyy-mm-dd.
export default function RuleEffectiveDateDialog({ open, title, description, confirmLabel, onConfirm, onClose }) {
  const [effectiveFrom, setEffectiveFrom] = useState(() => vietnamYmd(new Date()));
  const [wasOpen, setWasOpen] = useState(open);

  // Đặt lại ngày ngay trong lượt render khi hộp thoại vừa mở. Dùng effect thì lệnh đặt lại chạy trễ,
  // có thể xếp sau thao tác nhập của người dùng và ghi đè ngày vừa nhập.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setEffectiveFrom(vietnamYmd(new Date()));
    }
  }

  const dateValid = YMD_RE.test(effectiveFrom);

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
      <DialogContent className="border-ds-border-subtle bg-ds-surface-overlay text-ds-text-primary sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-ds-text-primary">{title}</DialogTitle>
          <DialogDescription className="text-sm text-ds-text-secondary">{description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="rule-effective-date-input" className="text-sm font-medium text-ds-text-primary">
            {COPY.dateLabel}
          </label>
          <DateInput
            id="rule-effective-date-input"
            value={effectiveFrom}
            onChange={(event) => setEffectiveFrom(event.target.value)}
            className="h-9 w-44 rounded-ds-md border-ds-border-subtle bg-ds-surface-card text-sm text-ds-text-primary"
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onClose?.()}>
            {COPY.cancel}
          </Button>
          <Button onClick={() => onConfirm?.(effectiveFrom)} disabled={!dateValid}>
            {confirmLabel || "Xác nhận"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
