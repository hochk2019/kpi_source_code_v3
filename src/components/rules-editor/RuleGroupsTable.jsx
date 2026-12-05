import React from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import CodeMultiSelect from "@/components/rules-editor/controls/CodeMultiSelect.jsx";
import InfoHint from "@/components/rules-editor/controls/InfoHint.jsx";
import RuleNumberInput from "@/components/rules-editor/controls/RuleNumberInput.jsx";
import TierEditor from "@/components/rules-editor/controls/TierEditor.jsx";
import { RULE_GROUPS_TABLE } from "@/components/rules-editor/rulesEditorCopy.js";

function codesSummary(codes) {
  if (!codes || codes.length === 0) return RULE_GROUPS_TABLE.noCodes;
  const shown = codes.slice(0, 2).join(", ");
  if (codes.length > 2) return `${shown}, ${RULE_GROUPS_TABLE.moreCodes(codes.length - 2)}`;
  return shown;
}

export default function RuleGroupsTable({
  groups,
  typeOptions,
  isReadOnly,
  onGroupCodesChange,
  onGroupNumberChange,
  onAddGroup,
}) {
  const entries = Object.values(groups || {});
  if (entries.length === 0) return null;

  // R8.9: trong bảng chọn của một nhóm, mã đang thuộc nhóm khác ghi "Đang ở Nhóm X".
  const optionsForGroup = (groupKey) =>
    (typeOptions || []).map((option) => {
      const code = String(option?.value || "").trim().toUpperCase();
      const owners = entries
        .filter((other) => other.key !== groupKey && (other.codes || []).includes(code))
        .map((other) => other.title || other.key);
      return owners.length ? { ...option, label: RULE_GROUPS_TABLE.ownedBy(owners.join(", ")) } : option;
    });

  return (
    <section aria-label={RULE_GROUPS_TABLE.sectionTitle} className="space-y-2 rounded-md border border-ds-border-subtle ds-subwell p-3">
      <h2 className="text-base font-semibold text-ds-text-primary">{RULE_GROUPS_TABLE.sectionTitle}</h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-ds-border-subtle text-left text-xs text-ds-text-secondary">
              <th className="py-2 pr-3 font-medium">{RULE_GROUPS_TABLE.colGroup}</th>
              <th className="py-2 pr-3 font-medium">{RULE_GROUPS_TABLE.colCodes}</th>
              <th className="whitespace-nowrap py-2 pr-3 font-medium">{RULE_GROUPS_TABLE.colBase} <InfoHint label={RULE_GROUPS_TABLE.colBase} text={RULE_GROUPS_TABLE.hintBase} /></th>
              <th className="whitespace-nowrap py-2 pr-3 font-medium">{RULE_GROUPS_TABLE.colPerItem} <InfoHint label={RULE_GROUPS_TABLE.colPerItem} text={RULE_GROUPS_TABLE.hintPerItem} /></th>
              <th className="whitespace-nowrap py-2 font-medium">{RULE_GROUPS_TABLE.colTiers} <InfoHint label={RULE_GROUPS_TABLE.colTiers} text={RULE_GROUPS_TABLE.hintTiers} /></th>
            </tr>
          </thead>
          <tbody>
            {entries.map((group) => (
              <tr key={group.key || group.title} className="border-b border-ds-border-subtle align-top">
                <td className="py-1.5 pr-3">
                  {isReadOnly ? (
                    <>
                      <div className="font-medium text-ds-text-primary">{group.title || group.key}</div>
                      {group.description ? (
                        <div className="mt-0.5 text-xs text-ds-text-secondary">{group.description}</div>
                      ) : null}
                    </>
                  ) : (
                    <div className="space-y-1">
                      <input
                        type="text"
                        value={group.title || ""}
                        onChange={(event) => onGroupNumberChange(group.key, "title", event.target.value)}
                        aria-label={`${RULE_GROUPS_TABLE.titleAria}: ${group.key}`}
                        placeholder={RULE_GROUPS_TABLE.titlePlaceholder}
                        className="w-36 rounded-md border border-ds-border-subtle bg-transparent px-2 py-1 text-sm font-medium text-ds-text-primary"
                      />
                      <input
                        type="text"
                        value={group.description || ""}
                        onChange={(event) => onGroupNumberChange(group.key, "description", event.target.value)}
                        aria-label={`${RULE_GROUPS_TABLE.descriptionAria}: ${group.key}`}
                        placeholder={RULE_GROUPS_TABLE.descriptionPlaceholder}
                        className="w-36 rounded-md border border-ds-border-subtle bg-transparent px-2 py-1 text-xs text-ds-text-secondary"
                      />
                    </div>
                  )}
                </td>
                <td className="py-1.5 pr-3">
                  <CodeMultiSelect
                    value={group.codes || []}
                    onChange={(codes) => onGroupCodesChange(group.key, codes)}
                    options={optionsForGroup(group.key)}
                    disabled={isReadOnly}
                    triggerLabel={codesSummary(group.codes)}
                    showChips={false}
                    tooltipTitle={group.title || group.key}
                  />
                </td>
                <td className="w-24 py-1.5 pr-3">
                  <RuleNumberInput
                    value={group.base}
                    onChange={(value) => onGroupNumberChange(group.key, "base", value)}
                    disabled={isReadOnly}
                    ariaLabel={RULE_GROUPS_TABLE.baseAria}
                  />
                </td>
                <td className="w-24 py-1.5 pr-3">
                  <RuleNumberInput
                    value={group.perItem}
                    onChange={(value) => onGroupNumberChange(group.key, "perItem", value)}
                    disabled={isReadOnly}
                    ariaLabel={RULE_GROUPS_TABLE.perItemAria}
                  />
                </td>
                <td className="py-1.5">
                  {!isReadOnly || group.tiers?.length ? (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          disabled={isReadOnly}
                          aria-label={`${group.tiers?.length ? RULE_GROUPS_TABLE.editTiers : RULE_GROUPS_TABLE.addTier}: ${group.title || group.key}`}
                          className="rounded-md border border-ds-border-subtle px-2 py-1 text-sm text-ds-text-primary hover:border-ds-accent disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {group.tiers?.length ? RULE_GROUPS_TABLE.tiersCount(group.tiers.length) : RULE_GROUPS_TABLE.addTier}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-80">
                        <TierEditor
                          tiers={group.tiers}
                          onChange={(nextTiers) => onGroupNumberChange(group.key, "tiers", nextTiers)}
                          tierMode={group.tierMode}
                          onTierModeChange={(mode) => onGroupNumberChange(group.key, "tierMode", mode)}
                          disabled={isReadOnly}
                          title="Các bậc cộng thêm"
                        />
                      </PopoverContent>
                    </Popover>
                  ) : (
                    <span className="text-ds-text-muted">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!isReadOnly && typeof onAddGroup === "function" ? (
        <button
          type="button"
          aria-label={RULE_GROUPS_TABLE.addGroupAria}
          onClick={onAddGroup}
          className="rounded-md border border-ds-border-subtle px-2 py-1 text-sm text-ds-text-primary hover:border-ds-accent"
        >
          {RULE_GROUPS_TABLE.addGroup}
        </button>
      ) : null}
    </section>
  );
}