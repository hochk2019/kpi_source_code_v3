/**
 * buildTodoRows — pure rows for the "Việc cần xử lý" panel (task 2.6, R8.11).
 *
 * Input counts come from the reporting read model / alerts summary; `can` flags
 * decide what the user may act on:
 *  - rows 1-2 (unassigned staff/team) are informational and always render when
 *    the count is above zero; the action link only appears with `can.assign`.
 *  - rows 3-4 (alerts, adjustments) are dropped entirely without the matching
 *    permission, so guests never see an action they cannot perform.
 *
 * Row shape: { id, count, tone, text, linkLabel, target }.
 * `target` is navigation-agnostic: { tab, focus } crosses pages through the
 * shell command bus, { reportView } switches inside the report.
 */
function asCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function buildTodoRows({
  unassignedStaff = 0,
  unassignedTeam = 0,
  unreviewedAlerts = 0,
  pendingAdjustments = 0,
  can = {},
} = {}) {
  const permissions = can && typeof can === "object" ? can : {};
  const rows = [];

  const staff = asCount(unassignedStaff);
  const team = asCount(unassignedTeam);
  const alerts = asCount(unreviewedAlerts);
  const pending = asCount(pendingAdjustments);

  if (staff > 0) {
    rows.push({
      id: "unassigned-staff",
      count: staff,
      tone: "amber",
      text: "Tờ khai chưa gán nhân viên",
      linkLabel: permissions.assign ? "Gán nhân viên" : null,
      target: permissions.assign ? { tab: "import", focus: "missing-staff" } : null,
    });
  }

  if (team > 0) {
    rows.push({
      id: "unassigned-team",
      count: team,
      tone: "amber",
      text: "Tờ khai chưa gán tổ đội",
      linkLabel: permissions.assign ? "Gán tổ đội" : null,
      target: permissions.assign ? { tab: "import", focus: "missing-team" } : null,
    });
  }

  if (alerts > 0 && permissions.reviewAlerts) {
    rows.push({
      id: "unreviewed-alerts",
      count: alerts,
      tone: "red",
      text: "Cảnh báo tờ khai chưa xem xét",
      linkLabel: "Xem cảnh báo",
      target: { tab: "import", focus: "alerts" },
    });
  }

  if (pending > 0 && permissions.reviewAdjustments) {
    rows.push({
      id: "pending-adjustments",
      count: pending,
      tone: "blue",
      text: "Phiếu cộng trừ chờ duyệt",
      linkLabel: "Xem điểm cộng trừ",
      target: { reportView: "adjustments" },
    });
  }

  return rows;
}
