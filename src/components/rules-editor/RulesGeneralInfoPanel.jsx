import React from "react";

import { Input } from "@/components/ui/input.tsx";
import {
  RULES_GENERAL_INFO,
  formatRuleDateOnly,
} from "@/components/rules-editor/rulesEditorCopy.js";

export default function RulesGeneralInfoPanel({
  rule,
  isReadOnly,
  currentVersion,
  savedVersion,
  onRuleChange,
}) {
  const versionNumber = savedVersion !== null && savedVersion !== undefined ? savedVersion : currentVersion;

  return (
    <section aria-label={RULES_GENERAL_INFO.name} className="space-y-4">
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
        <div>
          <label className="text-sm text-ds-text-secondary" htmlFor="rule-apply-from-input">
            {RULES_GENERAL_INFO.applyFrom}
          </label>
          <input
            id="rule-apply-from-input"
            type="date"
            value={rule.applyFrom || ""}
            onChange={(event) => onRuleChange({ ...rule, applyFrom: event.target.value })}
            disabled={isReadOnly}
            className="rounded-md border border-ds-border-strong bg-ds-surface-card px-2 py-1.5 text-sm text-ds-text-primary"
          />
        </div>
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