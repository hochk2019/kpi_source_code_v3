import { isYmd, resolveRuleEntry, vietnamYmd } from "../../../../packages/domain/src/ruleTimeline.js";
import { diffRuleSets } from "./ruleDiff.js";

/** Lịch của một phiên bản đã lưu, độc lập với bộ mặc định và bản nháp trong form. */
export function savedRuleEdition(snapshot, collection, today = vietnamYmd(new Date())) {
  const timeline = collection.timeline ?? [];
  const isDefault = collection.activeId === snapshot.id;
  const matches = (entry) =>
    entry?.ruleSetId === snapshot.id && entry.ruleVersion != null && snapshot.version != null &&
    Number(entry.ruleVersion) === Number(snapshot.version) && entry.rules &&
    diffRuleSets(entry.rules, snapshot).every(({ path }) => path === "applyFrom") &&
    Object.entries(snapshot.groups ?? {}).every(([key, group]) =>
      (group.tierMode === "cumulative") === (entry.rules.groups?.[key]?.tierMode === "cumulative"));
  const current = resolveRuleEntry(timeline, today);
  const versionEntries = timeline.filter(matches);
  const future = versionEntries.find((entry) => entry.effectiveFrom > today);
  if (matches(current) && (!current.effectiveFrom || current.effectiveFrom <= today)) {
    return { snapshot, isDefault, effectiveFrom: current.effectiveFrom, status: "Đang áp dụng" };
  }
  if (future) return { snapshot, isDefault, effectiveFrom: future.effectiveFrom, status: "Chờ hiệu lực" };
  if (versionEntries.length) {
    return { snapshot, isDefault, effectiveFrom: versionEntries.at(-1).effectiveFrom, status: "Đã từng áp dụng" };
  }
  const legacyDate = isDefault && !timeline.length && isYmd(snapshot.applyFrom) ? snapshot.applyFrom : null;
  return { snapshot, isDefault, effectiveFrom: legacyDate,
    status: legacyDate ? (legacyDate > today ? "Chờ hiệu lực" : "Đang áp dụng") : null };
}
