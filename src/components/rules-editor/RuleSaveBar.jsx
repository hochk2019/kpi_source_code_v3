import React, { useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import RuleChangesDialog from "@/components/rules-editor/RuleChangesDialog.jsx";
import { RULE_SAVE_BAR } from "@/components/rules-editor/rulesEditorCopy.js";

// Thanh cố định cuối vùng soạn (design 7.2, R6.3): số thay đổi, Xem thay đổi, Hoàn tác, Lưu; menu "⋯" chứa xuất/nhập/xóa.
export default function RuleSaveBar({
  changes = [],
  isReadOnly,
  saving,
  canDeleteRule,
  isDefaultRule = false,
  onSave,
  onReset,
  onExportCurrentRule,
  onImportCurrentRule,
  onExportAllRules,
  onImportAllRules,
  onDeleteRule,
}) {
  const [changesOpen, setChangesOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const currentRuleImportRef = useRef(null);
  const collectionImportRef = useRef(null);
  const count = changes.length;

  // Đóng menu trước khi chạy thao tác để không còn lớp nổi chồng lên hộp thoại xác nhận.
  const runMenuAction = (action) => () => {
    setMenuOpen(false);
    action();
  };

  return (
    <div className={isReadOnly ? "flex justify-end py-1" : "sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-ds-border-subtle bg-ds-surface-card px-1 py-3"}>
      {!isReadOnly && <>
      <span className="text-sm text-ds-text-secondary" aria-live="polite">
        {count === 0 ? RULE_SAVE_BAR.noChanges : RULE_SAVE_BAR.changesCount(count)}
      </span>
      <Button variant="ghost" size="sm" onClick={() => setChangesOpen(true)} disabled={count === 0}>
        {RULE_SAVE_BAR.viewChanges}
      </Button>
      <Button variant="ghost" size="sm" onClick={onReset} disabled={isReadOnly || count === 0}>
        {RULE_SAVE_BAR.undo}
      </Button>
      </>}

      <div className="ml-auto flex items-center gap-2">
        <input
          ref={currentRuleImportRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={onImportCurrentRule}
          disabled={isReadOnly}
          data-testid="import-rule-json"
        />
        <input
          ref={collectionImportRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={onImportAllRules}
          disabled={isReadOnly}
          data-testid="import-rules-collection"
        />
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size={isReadOnly ? "sm" : "icon"} aria-label={RULE_SAVE_BAR.more}>
              <MoreHorizontal className="size-4" />
              {isReadOnly && "Công cụ JSON"}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-60 flex-col gap-1 p-2">
            <Button variant="ghost" className="justify-start" onClick={runMenuAction(onExportCurrentRule)}>
              {RULE_SAVE_BAR.exportCurrent}
            </Button>
            {!isReadOnly && <Button
              variant="ghost"
              className="justify-start"
              disabled={isReadOnly}
              onClick={runMenuAction(() => currentRuleImportRef.current?.click())}
            >
              {RULE_SAVE_BAR.importCurrent}
            </Button>}
            <Button variant="ghost" className="justify-start" onClick={runMenuAction(onExportAllRules)}>
              {RULE_SAVE_BAR.exportAll}
            </Button>
            {!isReadOnly && <Button
              variant="ghost"
              className="justify-start"
              disabled={isReadOnly}
              onClick={runMenuAction(() => collectionImportRef.current?.click())}
            >
              {RULE_SAVE_BAR.importAll}
            </Button>}
            {!isReadOnly && <Button
              variant="ghost"
              className="justify-start text-ds-destructive"
              disabled={isReadOnly || !canDeleteRule || isDefaultRule}
              title={isDefaultRule ? RULE_SAVE_BAR.deleteInForceTitle : undefined}
              onClick={runMenuAction(onDeleteRule)}
            >
              {RULE_SAVE_BAR.delete}
            </Button>}
          </PopoverContent>
        </Popover>
        {!isReadOnly && <Button onClick={onSave} disabled={saving || count === 0}>
          {RULE_SAVE_BAR.save}
        </Button>}
      </div>

      <RuleChangesDialog open={changesOpen} onOpenChange={setChangesOpen} changes={changes} />
    </div>
  );
}
