import { describe, expect, it } from "vitest";

import { buildReportData } from "../packages/domain/src/reportingLegacyMath.js";

// Fixture R của design mục 3 (spec team-roster-upgrade): Hương ở Tổ 1 tới hết 2026-11-30,
// sang Tổ 2 từ 2026-12-01; alias "Huong NT".
const R = {
  version: 1,
  teams: [
    { id: "t1", name: "Tổ 1", members: [{ id: "minh", name: "Trần Văn Minh" }] },
    {
      id: "t2",
      name: "Tổ 2",
      members: [
        { id: "huong", name: "Nguyễn Thị Hương", aliases: ["Huong NT"] },
        { id: "lan", name: "Lan" },
      ],
    },
  ],
  formerTeams: [{ id: "t9", name: "Tổ cũ" }],
  departed: [{ id: "bao", name: "Bảo", leftOn: "2026-10-01", lastTeamId: "t1" }],
  memberships: [
    { memberId: "huong", teamId: "t1", from: null, to: "2026-11-30" },
    { memberId: "huong", teamId: "t2", from: "2026-12-01", to: null },
    { memberId: "bao", teamId: "t9", from: null, to: "2026-03-31" },
    { memberId: "bao", teamId: "t1", from: "2026-04-01", to: "2026-09-30" },
    { memberId: "lan", teamId: "t1", from: "2026-02-01", to: "2026-03-31" },
    { memberId: "lan", teamId: "t2", from: "2026-08-01", to: null },
  ],
};

function declRow(soTk, date, staff) {
  return {
    date,
    so_tk: soTk,
    mst: "0100000001",
    cong_ty: "CÔNG TY A",
    loai_hinh: "X",
    nhan_vien: staff,
    team: "",
    num_items: 1,
    licenses: 0,
  };
}

const isDeclarationRow = (row) => !`${row.so_tk}`.startsWith("Điểm bổ sung");

function buildTestReport() {
  const rows = [
    declRow("TK-NOV", "2026-11-20", "Nguyễn Thị Hương"),
    declRow("TK-DEC", "2026-12-05", "Nguyễn Thị Hương"),
    declRow("TK-ALIAS", "2026-12-06", "Huong NT"),
  ];
  const adjustments = [
    { month: "2026-11", staffName: "Nguyễn Thị Hương", totalPoints: 2, quantity: 1, status: "approved" },
    { month: "2026-12", staffName: "Nguyễn Thị Hương", teamName: "Tổ 1", totalPoints: 3, quantity: 1, status: "approved" },
  ];
  return buildReportData(rows, { roster: R, from: "2026-11-01", to: "2026-12-31", adjustments });
}

describe("buildReportData — chọn người và tổ theo timeline (design 5.5)", () => {
  it("tờ khai chia theo tổ của ngày tờ khai: Tổ 1 có 1, Tổ 2 có 2", () => {
    const report = buildTestReport();
    const teamsByName = new Map(report.teams.list.map((team) => [team.name, team]));

    const team1 = teamsByName.get("Tổ 1");
    const team2 = teamsByName.get("Tổ 2");
    expect(team1, "phải có entry Tổ 1").toBeDefined();
    expect(team2, "phải có entry Tổ 2").toBeDefined();
    expect(team1.rows.filter(isDeclarationRow).length).toBe(1);
    expect(team2.rows.filter(isDeclarationRow).length).toBe(2);
  });

  it("một entry nhân viên duy nhất 'Nguyễn Thị Hương' gom cả alias, đủ 3 tờ khai", () => {
    const report = buildTestReport();

    const entries = report.staff.list.filter((staff) => staff.name === "Nguyễn Thị Hương");
    expect(entries.length).toBe(1);
    expect(entries[0].rows.filter(isDeclarationRow).length).toBe(3);
    // Không được có entry riêng cho alias.
    expect(report.staff.list.some((staff) => staff.name === "Huong NT")).toBe(false);
  });

  it("điểm bổ sung tháng 11 rơi vào Tổ 1 (cuối tháng 11 chị còn ở Tổ 1)", () => {
    const report = buildTestReport();
    const staff = report.staff.list.find((entry) => entry.name === "Nguyễn Thị Hương");

    const nov = staff.rows.find((row) => !isDeclarationRow(row) && row.displayDate === "2026-11");
    expect(nov, "phải có dòng điểm bổ sung tháng 2026-11").toBeDefined();
    expect(nov.team).toBe("Tổ 1");
  });

  it("điểm bổ sung tháng 12 có team sẵn 'Tổ 1': tổ đã lưu thắng", () => {
    const report = buildTestReport();
    const staff = report.staff.list.find((entry) => entry.name === "Nguyễn Thị Hương");

    const dec = staff.rows.find((row) => !isDeclarationRow(row) && row.displayDate === "2026-12");
    expect(dec, "phải có dòng điểm bổ sung tháng 2026-12").toBeDefined();
    expect(dec.team).toBe("Tổ 1");
  });
});

// Fixture M của design 3.3/4.1 (spec team-roster-manager-dates): Sơn ở Tổ 1 tới hết 2026-11-30,
// sang Ban quản lý (management) từ 2026-12-01; Hà ở Tổ 1; Bình thuộc tổ quản lý cũ t9.
const M = {
  version: 1,
  teams: [
    { id: "team-ban-quan-ly", name: "Ban quản lý", kind: "management", members: [{ id: "son", name: "Phạm Văn Sơn" }] },
    { id: "t1", name: "Tổ 1", members: [{ id: "ha", name: "Đặng Thu Hà" }] },
  ],
  formerTeams: [{ id: "t9", name: "Quản lý cũ", kind: "management" }],
  departed: [{ id: "binh", name: "Bình", leftOn: "2026-06-01", lastTeamId: "t9" }],
  memberships: [
    { memberId: "son", teamId: "t1", from: null, to: "2026-11-30" },
    { memberId: "son", teamId: "team-ban-quan-ly", from: "2026-12-01", to: null },
    { memberId: "ha", teamId: "t1", from: null, to: null },
    { memberId: "binh", teamId: "t9", from: null, to: "2026-05-31" },
  ],
};

function plainRow(soTk, date, staff) {
  return {
    date,
    so_tk: soTk,
    mst: "0100000001",
    cong_ty: "CÔNG TY A",
    loai_hinh: "A11",
    nhan_vien: staff,
    team: "",
    num_items: 1,
    licenses: 0,
  };
}

// p = 0.4: điểm của một tờ khai A11 thường (1 hàng hóa, 0 giấy phép) theo luật mặc định,
// tính tay từ computeKPI — design 4.1.
const P = 0.4;

function buildMReport(from, to) {
  const rows = [
    plainRow("R1", "2026-11-15", "Phạm Văn Sơn"),
    plainRow("R2", "2026-12-02", "Phạm Văn Sơn"),
    plainRow("R3", "2026-12-02", "Đặng Thu Hà"),
  ];
  return buildReportData(rows, { roster: M, from, to });
}

describe("buildReportData — countOnly của design 4.1 (manager-dates)", () => {
  it("kỳ 11-12: summary decls 3, kpi 2p; tờ trong nhóm quản lý 0 điểm nhưng vẫn đếm", () => {
    const report = buildMReport("2026-11-01", "2026-12-31");
    expect(report.summary.decls).toBe(3);
    expect(report.summary.kpi).toBeCloseTo(2 * P, 5);
  });

  it("kỳ 11-12: team Ban quản lý countOnly true, decls 1, kpi 0", () => {
    const report = buildMReport("2026-11-01", "2026-12-31");
    const team = report.teams.list.find((entry) => entry.name === "Ban quản lý");
    expect(team, "phải có entry Ban quản lý").toBeDefined();
    expect(team.countOnly).toBe(true);
    expect(team.stats.decls).toBe(1);
    expect(team.stats.kpi).toBe(0);
  });

  it("kỳ 11-12: team Tổ 1 không có key countOnly, decls 2, kpi 2p", () => {
    const report = buildMReport("2026-11-01", "2026-12-31");
    const team = report.teams.list.find((entry) => entry.name === "Tổ 1");
    expect(team, "phải có entry Tổ 1").toBeDefined();
    expect(team).not.toHaveProperty("countOnly");
    expect(team.stats.decls).toBe(2);
    expect(team.stats.kpi).toBeCloseTo(2 * P, 5);
  });

  it("kỳ 11-12: Sơn decls 2, kpi p, không countOnly vì không phải mọi tờ đều count-only", () => {
    const report = buildMReport("2026-11-01", "2026-12-31");
    const staff = report.staff.list.find((entry) => entry.name === "Phạm Văn Sơn");
    expect(staff, "phải có entry Sơn").toBeDefined();
    expect(staff.stats.decls).toBe(2);
    expect(staff.stats.kpi).toBeCloseTo(P, 5);
    expect(staff).not.toHaveProperty("countOnly");
  });

  it("kỳ 11-12: dòng chi tiết r2 (tờ của Sơn trong nhóm quản lý) có kpi 0, r1 vẫn p", () => {
    const report = buildMReport("2026-11-01", "2026-12-31");
    const r2 = report.rows.find((row) => row.so_tk === "R2");
    const r1 = report.rows.find((row) => row.so_tk === "R1");
    expect(r2, "phải có dòng R2").toBeDefined();
    expect(r2.kpi).toBe(0);
    expect(r1.kpi).toBeCloseTo(P, 5);
  });

  it("kỳ riêng tháng 12: Sơn countOnly true, kpi 0; summary kpi p", () => {
    const report = buildMReport("2026-12-01", "2026-12-31");
    const staff = report.staff.list.find((entry) => entry.name === "Phạm Văn Sơn");
    expect(staff, "phải có entry Sơn").toBeDefined();
    expect(staff.countOnly).toBe(true);
    expect(staff.stats.kpi).toBe(0);
    expect(report.summary.kpi).toBeCloseTo(P, 5);
  });

  it("roster không có nhóm quản lý: entry nhân viên và tổ không có key countOnly", () => {
    const report = buildTestReport();
    for (const staff of report.staff.list) {
      expect(staff, `staff ${staff.name} không được có key countOnly`).not.toHaveProperty("countOnly");
    }
    for (const team of report.teams.list) {
      expect(team, `team ${team.name} không được có key countOnly`).not.toHaveProperty("countOnly");
    }
  });
});

// Fixture M2 cho cng-5md3: như M nhưng Ban quản lý có thêm Hoa và Tổ 1 có thêm Khoa —
// cả hai đều không truyền tờ khai nào trong kỳ.
const M2 = {
  version: 1,
  teams: [
    {
      id: "team-ban-quan-ly",
      name: "Ban quản lý",
      kind: "management",
      members: [
        { id: "son", name: "Phạm Văn Sơn" },
        { id: "hoa", name: "Trần Thị Hoa" },
      ],
    },
    {
      id: "t1",
      name: "Tổ 1",
      members: [
        { id: "ha", name: "Đặng Thu Hà" },
        { id: "khoa", name: "Vũ Đức Khoa" },
      ],
    },
  ],
  formerTeams: [],
  departed: [],
  memberships: [
    { memberId: "son", teamId: "t1", from: null, to: "2026-11-30" },
    { memberId: "son", teamId: "team-ban-quan-ly", from: "2026-12-01", to: null },
    { memberId: "hoa", teamId: "team-ban-quan-ly", from: null, to: null },
    { memberId: "ha", teamId: "t1", from: null, to: null },
    { memberId: "khoa", teamId: "t1", from: null, to: null },
  ],
};
function buildM2Report(from, to) {
  const rows = [
    plainRow("R3", "2026-12-02", "Đặng Thu Hà"),
  ];
  return buildReportData(rows, { roster: M2, from, to });
}

describe("buildReportData — countOnly cho quản lý không truyền tờ (cng-5md3)", () => {
  it("quản lý 0 tờ khai trong kỳ vẫn countOnly — không lọt xếp hạng nhân viên", () => {
    const report = buildM2Report("2026-11-01", "2026-12-31");
    const hoa = report.staff.list.find((entry) => entry.name === "Trần Thị Hoa");
    expect(hoa, "phải có entry Hoa (seed từ roster)").toBeDefined();
    expect(hoa.stats.decls).toBe(0);
    expect(hoa.countOnly).toBe(true);
  });

  it("nhân viên thường 0 tờ khai KHÔNG countOnly — vẫn xếp hạng bình thường", () => {
    const report = buildM2Report("2026-11-01", "2026-12-31");
    const khoa = report.staff.list.find((entry) => entry.name === "Vũ Đức Khoa");
    expect(khoa, "phải có entry Khoa (seed từ roster)").toBeDefined();
    expect(khoa.stats.decls).toBe(0);
    expect(khoa).not.toHaveProperty("countOnly");
  });

  it("Sơn 0 tờ trong kỳ riêng tháng 11 (cuối kỳ còn ở Tổ 1): KHÔNG countOnly", () => {
    const rows = [plainRow("R1", "2026-12-02", "Đặng Thu Hà")];
    const report = buildReportData(rows, { roster: M2, from: "2026-11-01", to: "2026-11-30" });
    const son = report.staff.list.find((entry) => entry.name === "Phạm Văn Sơn");
    expect(son, "phải có entry Sơn").toBeDefined();
    expect(son.stats.decls).toBe(0);
    expect(son).not.toHaveProperty("countOnly");
  });

  it("Sơn 0 tờ trong kỳ riêng tháng 12 (cuối kỳ đã sang Ban quản lý): countOnly true", () => {
    const rows = [plainRow("R3", "2026-12-02", "Đặng Thu Hà")];
    const report = buildReportData(rows, { roster: M2, from: "2026-12-01", to: "2026-12-31" });
    const son = report.staff.list.find((entry) => entry.name === "Phạm Văn Sơn");
    expect(son, "phải có entry Sơn").toBeDefined();
    expect(son.stats.decls).toBe(0);
    expect(son.countOnly).toBe(true);
  });
});
