// Model thuần tính tác động của việc đổi bộ quy tắc lên KPI (design 7.3).
// computeKPI là hàm truyền vào — model không phụ thuộc cách tính KPI thật.
// Làm tròn một chữ số thập phân chỉ ở bước cuối để tránh cộng dồn sai số float.

function round1(value) {
  return Math.round(value * 10) / 10;
}

function compareEntries(a, b) {
  const byDiff = Math.abs(b.diff) - Math.abs(a.diff);
  if (byDiff !== 0) return byDiff;
  return a.name.localeCompare(b.name, "vi");
}

// design 6.2 spec kpi-date-effective-scoring: moi phia nhan mot bo quy tac HOAC mot ham
// (row) => rule de tinh theo ngay tung dong; truyen object thi y nhu truoc.
function ruleOf(side, row) {
  return typeof side === "function" ? side(row) : side;
}

export function summarizeRuleImpact(rows, savedRule, draftRule, computeKPI) {
  const staffMap = new Map();
  const teamMap = new Map();
  let totalBefore = 0;
  let totalAfter = 0;

  for (const row of rows || []) {
    const before = computeKPI(row, ruleOf(savedRule, row));
    const after = computeKPI(row, ruleOf(draftRule, row));
    totalBefore += before;
    totalAfter += after;

    const name = row.nhan_vien || "Chưa gán";
    const team = row.team || "—";

    if (!staffMap.has(name)) staffMap.set(name, { name, team, count: 0, before: 0, after: 0 });
    const staffEntry = staffMap.get(name);
    staffEntry.count += 1;
    staffEntry.before += before;
    staffEntry.after += after;

    if (!teamMap.has(team)) teamMap.set(team, { team, count: 0, before: 0, after: 0 });
    const teamEntry = teamMap.get(team);
    teamEntry.count += 1;
    teamEntry.before += before;
    teamEntry.after += after;
  }

  const byStaff = [...staffMap.values()]
    .map((entry) => ({
      name: entry.name,
      team: entry.team,
      count: entry.count,
      before: round1(entry.before),
      after: round1(entry.after),
      diff: round1(entry.after - entry.before),
    }))
    .sort(compareEntries);

  const byTeam = [...teamMap.values()]
    .map((entry) => ({
      team: entry.team,
      count: entry.count,
      before: round1(entry.before),
      after: round1(entry.after),
      diff: round1(entry.after - entry.before),
    }))
    .sort((a, b) => compareEntries({ ...a, name: a.team }, { ...b, name: b.team }));

  return {
    totalBefore: round1(totalBefore),
    totalAfter: round1(totalAfter),
    byStaff,
    byTeam,
  };
}
