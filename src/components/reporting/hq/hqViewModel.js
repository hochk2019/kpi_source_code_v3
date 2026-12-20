// hqViewModel — helper thuan cua tab "Theo hai quan" (spec hq-office-stats D6, design muc 5).
// Du lieu dau vao la `offices` cua read model /reporting/view (D4): da xep decls desc,
// hoa thi ma tang dan, ma rong (pseudo-office "Chua ro chi cuc") dung CUOI.

export const HQ_UNKNOWN_NAME = "Chưa rõ chi cục";

function safeOffices(offices) {
  return Array.isArray(offices) ? offices.filter((office) => office && typeof office === "object") : [];
}

// R6: footnote ve do bao phu du lieu chi hien khi ky co pseudo-office (to khai chua co ma).
export function hasPseudoOffice(offices) {
  return safeOffices(offices).some((office) => office.maHq === "");
}

// ---------------------------------------------------------------------------
// spec hq-view-upgrade design muc 2: dai 4 so + nhan dinh trong ky cho tab "Theo hai quan"
// kieu B. Thuan; dau vao la offices (da co prevDecls/staff/unassigned) + officesPreviousOnly.

const DEPENDENT_MIN_ASSIGNED = 5;
const DEPENDENT_SHARE = 0.8;
const MOVER_MIN_PREV = 10;
const MOVER_MIN_CHANGE = 0.2;
const DEPENDENT_LIST_MAX = 4;

const viInt = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const pct = (ratio) => `${viInt.format(Math.round(ratio * 100))}%`;

function officeName(office) {
  if (typeof office.displayName === "string" && office.displayName) return office.displayName;
  return office.maHq || HQ_UNKNOWN_NAME;
}

export function buildHqOverview({ offices, previousOnly } = {}) {
  const rows = safeOffices(offices).map((office) => {
    const decls = Number(office.decls) || 0;
    const prevDecls = Number(office.prevDecls) || 0;
    const unassigned = Number(office.unassigned) || 0;
    const staff = Array.isArray(office.staff) ? office.staff : [];
    const assigned = decls - unassigned;
    const top = staff[0] || null;
    const dependent = assigned >= DEPENDENT_MIN_ASSIGNED && top !== null
      && (staff.length === 1 || (Number(top.decls) || 0) / assigned >= DEPENDENT_SHARE);
    return {
      ...office,
      name: officeName(office),
      decls,
      prevDecls,
      unassigned,
      staff,
      assigned,
      dependent,
      change: prevDecls > 0 ? (decls - prevDecls) / prevDecls : null,
    };
  });
  const gone = Array.isArray(previousOnly) ? previousOnly.filter((item) => item && Number(item.decls) > 0) : [];

  const totalDecls = rows.reduce((sum, row) => sum + row.decls, 0);
  const top3 = rows.slice(0, 3);
  const strip = {
    totalDecls,
    officeCount: rows.filter((row) => row.maHq !== "").length,
    prevTotal: rows.reduce((sum, row) => sum + row.prevDecls, 0) + gone.reduce((sum, item) => sum + (Number(item.decls) || 0), 0),
    top3Share: totalDecls > 0 ? top3.reduce((sum, row) => sum + row.decls, 0) / totalDecls : 0,
    top3Names: top3.map((row) => row.name),
    unassignedDecls: rows.reduce((sum, row) => sum + row.unassigned, 0),
    unassignedOffices: rows.filter((row) => row.unassigned > 0).length,
  };

  const insights = [];
  const movers = rows.filter((row) => row.prevDecls >= MOVER_MIN_PREV);
  const up = movers
    .filter((row) => row.change >= MOVER_MIN_CHANGE)
    .sort((a, b) => (b.decls - b.prevDecls) - (a.decls - a.prevDecls))[0];
  if (up) {
    insights.push({
      kind: "up",
      maHq: up.maHq,
      action: "select",
      text: `${up.name} tăng ${pct(up.change)} so với kỳ trước (${viInt.format(up.prevDecls)} → ${viInt.format(up.decls)} tờ).`,
    });
  }
  const down = movers
    .filter((row) => row.change <= -MOVER_MIN_CHANGE)
    .sort((a, b) => (a.decls - a.prevDecls) - (b.decls - b.prevDecls))[0];
  if (down) {
    insights.push({
      kind: "down",
      maHq: down.maHq,
      action: "select",
      text: `${down.name} giảm ${pct(-down.change)} so với kỳ trước (${viInt.format(down.prevDecls)} → ${viInt.format(down.decls)} tờ).`,
    });
  }
  const dependent = rows.filter((row) => row.dependent);
  if (dependent.length > 0) {
    const listed = dependent
      .slice(0, DEPENDENT_LIST_MAX)
      .map((row) => `${row.name} (${row.staff[0].staffName})`)
      .join(", ");
    const more = dependent.length > DEPENDENT_LIST_MAX ? ` và ${dependent.length - DEPENDENT_LIST_MAX} chi cục khác` : "";
    insights.push({
      kind: "dependent",
      action: "none",
      text: `${dependent.length} chi cục phụ thuộc một người (người đó khai từ 80% số tờ đã gán): ${listed}${more}. Nên có người dự phòng khi nghỉ phép.`,
    });
  }
  const noStaffAll = rows.filter((row) => row.decls > 0 && row.unassigned === row.decls);
  if (noStaffAll.length > 0) {
    const shown = noStaffAll.slice(0, DEPENDENT_LIST_MAX).map((row) => `${row.name} (${viInt.format(row.decls)} tờ)`).join(", ");
    const listed = noStaffAll.length > DEPENDENT_LIST_MAX ? `${shown} và ${noStaffAll.length - DEPENDENT_LIST_MAX} chi cục khác` : shown;
    insights.push({
      kind: "noStaffAll",
      maHq: noStaffAll[0].maHq,
      action: "noStaff",
      text: `Chưa ai được gán ở ${listed} — các tờ này chưa tính KPI cho nhân viên nào.`,
    });
  }
  const noStaff = rows
    .filter((row) => row.unassigned > 0 && row.unassigned < row.decls)
    .reduce((best, row) => (best === null || row.unassigned > best.unassigned ? row : best), null);
  if (noStaff) {
    insights.push({
      kind: "noStaff",
      maHq: noStaff.maHq,
      action: "noStaff",
      text: `${noStaff.name} có ${viInt.format(noStaff.unassigned)} tờ chưa gán nhân viên (${pct(noStaff.unassigned / noStaff.decls)} số tờ tại chi cục).`,
    });
  }
  if (gone.length > 0) {
    insights.push({
      kind: "gone",
      action: "none",
      text: `Có ${gone.length} chi cục có tờ khai kỳ trước nhưng kỳ này chưa có: ${gone.map((item) => officeName(item)).join(", ")}.`,
    });
  }

  return { rows, strip, insights };
}
