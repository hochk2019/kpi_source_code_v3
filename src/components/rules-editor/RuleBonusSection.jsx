import React from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip.tsx";
import { InfoIcon } from "lucide-react";
import RuleNumberInput from "@/components/rules-editor/controls/RuleNumberInput.jsx";
import { RULE_BONUS_SECTION } from "@/components/rules-editor/rulesEditorCopy.js";

export default function RuleBonusSection({ rule, isReadOnly, onRuleChange }) {
  const handleCoChange = (patch) => {
    onRuleChange({
      ...rule,
      bonuses: {
        ...rule?.bonuses,
        co: {
          ...rule?.bonuses?.co,
          ...patch,
        },
      },
    });
  };

  const co = rule?.bonuses?.co || {};

  return (
    <section aria-label={RULE_BONUS_SECTION.title} className="space-y-2 rounded-md border border-ds-border-subtle ds-subwell p-3">
      <h2 className="text-base font-semibold text-ds-text-primary">{RULE_BONUS_SECTION.title}</h2>

      <div className="flex flex-wrap items-center gap-6">
        <label className="inline-flex items-center gap-2 text-sm text-ds-text-primary">
          <input
            type="checkbox"
            checked={Boolean(co.enabled)}
            onChange={(event) => handleCoChange({ enabled: event.target.checked })}
            disabled={isReadOnly}
          />
          {RULE_BONUS_SECTION.enabled}
        </label>
        <div>
          <label className="text-sm text-ds-text-secondary" htmlFor="co-per-declaration">
            {RULE_BONUS_SECTION.perDeclaration}{" "}
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label={`Giải thích: ${RULE_BONUS_SECTION.perDeclaration}`} className="inline-flex size-4 align-middle text-ds-text-muted">
                  <InfoIcon className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs text-xs">{RULE_BONUS_SECTION.hintPerDeclaration}</TooltipContent>
            </Tooltip>
          </label>
          <RuleNumberInput
            value={co.points ?? 0}
            onChange={(value) => handleCoChange({ points: value })}
            disabled={isReadOnly}
            ariaLabel={RULE_BONUS_SECTION.perDeclaration}
          />
        </div>
        <div>
          <div className="flex items-center gap-1">
            <label className="text-sm text-ds-text-secondary" htmlFor="co-per-line">
              {RULE_BONUS_SECTION.perLine}
            </label>
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" disabled={isReadOnly} className="inline-flex size-4 text-ds-text-muted">
                  <InfoIcon className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs text-xs">
                Chỉ nhân với các dòng đã khai báo C/O hợp lệ.
              </TooltipContent>
            </Tooltip>
          </div>
          <RuleNumberInput
            value={co.perLine ?? 0}
            onChange={(value) => handleCoChange({ perLine: value })}
            disabled={isReadOnly}
            ariaLabel={RULE_BONUS_SECTION.perLine}
          />
        </div>
      </div>
    </section>
  );
}