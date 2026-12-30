import React from "react";
import { AskAbout } from "../ai-assistant/AskAbout.jsx";

import { Input } from "@/components/ui/input.tsx";
import {
  RULES_GENERAL_INFO,
  formatRuleDateOnly,
} from "@/components/rules-editor/rulesEditorCopy.js";

// design 6.4 spec kpi-date-effective-scoring: bo o nhap ngay; bo dang ap dung hien nhan "Dang ap dung tu…"
// (ngay do may chu dong dau theo lich ap dung, khong cho sua tay nua).
export default function RulesGeneralInfoPanel({
  rule,
  isReadOnly,
  currentVersion,
  savedVersion,
  inForceApplyLabel = null,
  onRuleChange,
  showAssistant = true,
}) {
  const versionNumber = savedVersion !== null && savedVersion !== undefined ? savedVersion : currentVersion;

  return (
    <section aria-label={RULES_GENERAL_INFO.name} className="space-y-4">
      {showAssistant && <AskAbout kind="rule" id={rule.id} />}
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
        <div>
          <label className="text-sm text-ds-text-secondary" htmlFor="rule-name-input">
            {RULES_GENERAL_INFO.name}
          </label>
          <Input
            id="rule-name-input"
            value={rule.name || ""}
            onChange={(event) => onRuleChange({ ...rule, name: event.target.value })}
            disabled={isReadOnly}
          />
        </div>
        <div>
          <label className="text-sm text-ds-text-secondary" htmlFor="rule-note-input">
            {RULES_GENERAL_INFO.note}
          </label>
          <Input
            id="rule-note-input"
            value={rule.description || ""}
            onChange={(event) => onRuleChange({ ...rule, description: event.target.value })}
            disabled={isReadOnly}
          />
        </div>
      <div className="flex items-center gap-3">
        {inForceApplyLabel ? (
          <p className="text-sm font-medium text-ds-text-primary">{inForceApplyLabel}</p>
        ) : null}
        <div className="text-xs text-ds-text-secondary">
          {RULES_GENERAL_INFO.version(
            versionNumber !== null && versionNumber !== undefined ? versionNumber : "—",
            formatRuleDateOnly(rule.updatedAt)
          )}
        </div>
      </div>
      </div>
    </section>
  );
}
