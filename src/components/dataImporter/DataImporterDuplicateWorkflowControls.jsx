import React, { useState } from "react";

import { Wrench, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import ReconcileDialog from "@/components/dataImporter/reconcile/ReconcileDialog.jsx";
import { RECONCILE_COPY } from "@/components/dataImporter/reconcile/reconcileCopy.js";

const ITEM_CLASS =
  "flex w-full min-h-9 items-center gap-2 rounded-md px-2 text-left text-sm text-[color:var(--ds-text-primary)] transition hover:bg-[color:var(--ds-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50";

/** Menu "Công cụ": xử lý tờ khai trùng, đối chiếu lại kỳ trên máy chủ, và các công cụ khác do panel truyền vào. */
export default function DataImporterDuplicateWorkflowControls({
  canResolveDuplicates11 = false,
  duplicate11GroupCount = 0,
  duplicate11TotalRows = 0,
  duplicate11PlannedRemovalCount = 0,
  duplicate11PlannedReviewGroups = 0,
  canEdit = false,
  mode = "saved",
  canAutoReconcile = false,
  onDeleteDuplicates11,
  reconcileFrom = "",
  reconcileTo = "",
  onReconcileApplied,
  extraToolsContent = null,
}) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const showReconcileItem = canAutoReconcile && canEdit && mode === "saved";
  const hasTools =
    canResolveDuplicates11 || showReconcileItem || Boolean(extraToolsContent);
  if (!hasTools) return null;

  return (
    <>
      <Popover open={toolsOpen} onOpenChange={setToolsOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="h-11 px-3 md:h-9"
            aria-label="Công cụ danh sách tờ khai"
          >
            <Wrench className="h-4 w-4" aria-hidden />
            Công cụ
            <ChevronDown className="h-4 w-4 opacity-60" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 space-y-1 p-2">
          {showReconcileItem ? (
            <button
              type="button"
              onClick={() => {
                setToolsOpen(false);
                setReconcileOpen(true);
              }}
              className={ITEM_CLASS}
              title={RECONCILE_COPY.dialog.menuItemTitle}
            >
              {RECONCILE_COPY.dialog.menuItem}
            </button>
          ) : null}

          {canResolveDuplicates11 ? (
            <button type="button" onClick={onDeleteDuplicates11} className={ITEM_CLASS}>
              Xử lý tờ khai trùng 11 số đầu
            </button>
          ) : null}

          {duplicate11GroupCount > 0 ? (
            <p className="px-2 py-1 text-xs text-[color:var(--ds-text-muted)]">
              {duplicate11GroupCount} nhóm trùng · {duplicate11TotalRows} dòng
              {duplicate11PlannedRemovalCount
                ? ` · dự kiến xoá ${duplicate11PlannedRemovalCount}`
                : ""}
              {duplicate11PlannedReviewGroups
                ? ` · ${duplicate11PlannedReviewGroups} nhóm cần rà soát`
                : ""}
            </p>
          ) : null}

          {extraToolsContent}
        </PopoverContent>
      </Popover>

      <ReconcileDialog
        open={reconcileOpen}
        from={reconcileFrom}
        to={reconcileTo}
        onClose={() => setReconcileOpen(false)}
        onApplied={onReconcileApplied}
      />
    </>
  );
}
