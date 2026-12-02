// Model thuan cho tab Lich su phien ban (design 7.6 cua spec kpi-reconcile-and-rules).
// Moi row: { entry, previous, changes } — previous la ban ke tiep CUNG bo quy tac trong
// danh sach (khong phai ban ke tiep cua toan danh sach), nen so sanh khong bao gio nhay
// sang bo khac. changes = null voi ban dau tien cua moi bo (khong co gi de so).

import { diffRuleSets } from "@/components/rules-editor/model/ruleDiff.js";

function setIdOf(entry) {
  return entry.ruleId || entry.snapshot?.id || "";
}

export function buildHistoryRows(entries, { ruleId = null } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  return list
    .map((entry, index) => {
      const setId = setIdOf(entry);
      const previous = list.slice(index + 1).find((candidate) => setIdOf(candidate) === setId) || null;
      return {
        entry,
        previous,
        changes: previous ? diffRuleSets(previous.snapshot, entry.snapshot) : null,
      };
    })
    .filter((row) => ruleId === null || setIdOf(row.entry) === ruleId);
}

const ACTION_LABELS = {
  save: "Lưu",
  import: "Nhập từ file",
  restore: "Khôi phục",
  restore_collection: "Khôi phục toàn bộ",
};

export function historyActionLabel(action) {
  return ACTION_LABELS[action] || "—";
}
