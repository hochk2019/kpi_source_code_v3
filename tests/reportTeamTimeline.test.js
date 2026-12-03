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
