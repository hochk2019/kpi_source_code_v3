import React from "react";

import { RULE_CHANGES_DIALOG } from "@/components/rules-editor/rulesEditorCopy.js";

// Bang danh sach thay doi tu diffRuleSets (design 7.3): dung chung cho hop thoai
// "Xem thay doi" va hang mo rong trong tab Lich su phien ban (design 7.6).
export default function RuleChangesTable({ changes = [] }) {
  if (changes.length === 0) {
    return <p className="text-sm text-ds-text-secondary">{RULE_CHANGES_DIALOG.empty}</p>;
  }
  return (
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
  );
}
