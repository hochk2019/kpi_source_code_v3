import React from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip.tsx";
import { InfoIcon } from "lucide-react";
import RuleNumberInput from "@/components/rules-editor/controls/RuleNumberInput.jsx";
import {
  RULE_BONUS_SECTION,
  RULE_CHANNEL_SECTION,
} from "@/components/rules-editor/rulesEditorCopy.js";

const CHANNEL_HINT_ID = "channel-bonus-hint";

const CHANNEL_FIELDS = [
  { key: "xanh", id: "channel-xanh", label: RULE_CHANNEL_SECTION.xanh },
  { key: "vang", id: "channel-vang", label: RULE_CHANNEL_SECTION.vang },
  { key: "do", id: "channel-do", label: RULE_CHANNEL_SECTION.do },
];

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
  const rawChannel = rule?.bonuses?.channel || {};
  const channel = {
    ...rawChannel,
    enabled: rawChannel.enabled ?? true,
    label: rawChannel.label || RULE_CHANNEL_SECTION.title,
    xanh: rawChannel.xanh ?? 0,
    vang: rawChannel.vang ?? 0,
    do: rawChannel.do ?? 0,
  };

  const handleChannelChange = (patch) => {
    onRuleChange({
      ...rule,
      bonuses: {
        ...rule?.bonuses,
        channel: {
          ...channel,
          ...patch,
        },
      },
    });
  };

  return (
    <div className="space-y-3">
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
                    <InfoIcon className="size-4" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs">{RULE_BONUS_SECTION.hintPerDeclaration}</TooltipContent>
              </Tooltip>
            </label>
            <RuleNumberInput
              id="co-per-declaration"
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
                  <button
                    type="button"
                    aria-label={`Giải thích: ${RULE_BONUS_SECTION.perLine}`}
                    disabled={isReadOnly}
                    className="inline-flex size-4 text-ds-text-muted"
                  >
                    <InfoIcon className="size-4" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs">
                  Chỉ nhân với các dòng đã khai báo C/O hợp lệ.
                </TooltipContent>
              </Tooltip>
            </div>
            <RuleNumberInput
              id="co-per-line"
              value={co.perLine ?? 0}
              onChange={(value) => handleCoChange({ perLine: value })}
              disabled={isReadOnly}
              ariaLabel={RULE_BONUS_SECTION.perLine}
            />
          </div>
        </div>
      </section>

      <section aria-label={RULE_CHANNEL_SECTION.title} className="space-y-2 rounded-md border border-ds-border-subtle ds-subwell p-3">
        <h2 className="text-base font-semibold text-ds-text-primary">{RULE_CHANNEL_SECTION.title}</h2>
        <p id={CHANNEL_HINT_ID} className="text-sm text-ds-text-muted">{RULE_CHANNEL_SECTION.hint}</p>

        <div className="flex flex-wrap items-end gap-6">
          <label className="inline-flex items-center gap-2 pb-1.5 text-sm text-ds-text-primary">
            <input
              type="checkbox"
              checked={Boolean(channel.enabled)}
              onChange={(event) => handleChannelChange({ enabled: event.target.checked })}
              disabled={isReadOnly}
            />
            {RULE_CHANNEL_SECTION.enabled}
          </label>
          {CHANNEL_FIELDS.map(({ key, id, label }) => (
            <div key={key}>
              <label className="text-sm text-ds-text-secondary" htmlFor={id}>
                {label}
              </label>
              <RuleNumberInput
                id={id}
                step="0.1"
                value={channel[key]}
                onChange={(value) => handleChannelChange({ [key]: value })}
                disabled={isReadOnly}
                ariaLabel={label}
                ariaDescribedBy={CHANNEL_HINT_ID}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}