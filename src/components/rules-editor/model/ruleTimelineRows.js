// Model thuan tuy cua muc "Lich ap dung" (design 6.5, spec kpi-date-effective-scoring):
// bien lich ap dung thanh hang hien thi, moi nhat xep truoc.
// Dong 1: nhan khoang "Từ dd/mm/yyyy đến dd/mm/yyyy" — moc mo dung "· nay", moc goc dung "Từ đầu".
// Dong 2: "<tên bộ> · phiên bản N". Dong 3 (panel dung): actor + savedAt tho.

import { timelinePeriods } from "../../../../packages/domain/src/ruleTimeline.js";

function ddmmyyyy(ymd) {
  const [year, month, day] = String(ymd).split("-");
  return `${day}/${month}/${year}`;
}

function periodLabel({ from, to }) {
  const start = from === null ? "đầu" : ddmmyyyy(from);
  if (to === null) {
    return `Từ ${start} · nay`;
  }
  return `Từ ${start} đến ${ddmmyyyy(to)}`;
}

export function buildTimelineRows(timeline) {
  if (!Array.isArray(timeline) || timeline.length === 0) {
    return [];
  }
  return timelinePeriods(timeline)
    .slice()
    .reverse()
    .map((period) => ({
      id: period.entry.id,
      periodLabel: periodLabel(period),
      ruleLabel: `${period.entry.ruleName} · phiên bản ${period.entry.ruleVersion}`,
      actor: period.entry.actor,
      savedAt: period.entry.savedAt,
      entry: period.entry,
    }));
}
