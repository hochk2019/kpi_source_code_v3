import { adjustmentsHref, declarationsHref } from "@/components/reporting/shared/reportLinks.js";

/**
 * buildTodoRows — các dòng của khối "Việc cần xử lý" (spec report-page-upgrade design 6.5).
 *
 * `counts` lấy từ dải số của trang Tờ khai cho đúng kỳ đang xem: { noStaff, noTeam, unreviewed, late };
 * `pendingAdjustments` lấy từ phiếu cộng trừ. Dòng có số 0 bị bỏ.
 *  - hai dòng "chưa gán" luôn hiện khi có số; liên kết chỉ có khi `can.assign`;
 *  - "chưa rà soát" và "về muộn" cần `can.reviewAlerts`, "phiếu chờ duyệt" cần `can.reviewAdjustments`,
 *    không có quyền thì bỏ hẳn dòng để khách không thấy việc mình không làm được.
 *
 * Dòng: { id, count, tone, text, linkLabel, href }; href là địa chỉ thật (`<a href>`).
 */
function asCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function buildTodoRows({ counts = {}, pendingAdjustments = 0, from = "", to = "", can = {} } = {}) {
  const permissions = can && typeof can === "object" ? can : {};
  const source = counts && typeof counts === "object" ? counts : {};
  const link = (flags) => declarationsHref({ from, to, flags });
  const rows = [];

  const noStaff = asCount(source.noStaff);
  if (noStaff > 0) {
    rows.push({
      id: "unassigned-staff",
      count: noStaff,
      tone: "amber",
      text: "Tờ khai chưa gán nhân viên",
      linkLabel: permissions.assign ? "Gán nhân viên" : null,
      href: permissions.assign ? link("noStaff") : null,
    });
  }

  const noTeam = asCount(source.noTeam);
  if (noTeam > 0) {
    rows.push({
      id: "unassigned-team",
      count: noTeam,
      tone: "amber",
      text: "Tờ khai chưa gán tổ đội",
      linkLabel: permissions.assign ? "Gán tổ đội" : null,
      href: permissions.assign ? link("noTeam") : null,
    });
  }

  const unreviewed = asCount(source.unreviewed);
  if (unreviewed > 0 && permissions.reviewAlerts) {
    rows.push({ id: "unreviewed", count: unreviewed, tone: "red", text: "Tờ khai chưa rà soát", linkLabel: "Rà soát", href: link("unreviewed") });
  }

  const late = asCount(source.late);
  if (late > 0 && permissions.reviewAlerts) {
    rows.push({ id: "late", count: late, tone: "amber", text: "Tờ khai về muộn", linkLabel: "Xem tờ khai", href: link("late") });
  }

  const pending = asCount(pendingAdjustments);
  if (pending > 0 && permissions.reviewAdjustments) {
    rows.push({
      id: "pending-adjustments",
      count: pending,
      tone: "blue",
      text: "Phiếu cộng trừ chờ duyệt",
      linkLabel: "Duyệt phiếu",
      href: adjustmentsHref({ from, to, status: "pending" }),
    });
  }

  return rows;
}
