import { describe, expect, it } from "vitest";

import {
  buildTeamTimeline,
  lastDayOfMonth,
  periodsOfMember,
  resolveTeamMember,
} from "../packages/domain/src/teamTimeline.js";

// Fixture R của design mục 3 (spec team-roster-upgrade).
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

const resolve = (rawName, ymd, roster = R) =>
  resolveTeamMember(buildTeamTimeline(roster), rawName, ymd);

describe("resolveTeamMember — bảng của design mục 3", () => {
  const rows = [
    ["Nguyễn Thị Hương", "2026-11-30", true, "Nguyễn Thị Hương", "Tổ 1"],
    ["Nguyễn Thị Hương", "2026-12-01", true, "Nguyễn Thị Hương", "Tổ 2"],
    ["huong nt", "2026-12-15", true, "Nguyễn Thị Hương", "Tổ 2"],
    ["NGUYEN THI HUONG", "2026-06-01", true, "Nguyễn Thị Hương", "Tổ 1"],
    ["Trần Văn Minh", "2020-01-01", true, "Trần Văn Minh", "Tổ 1"],
    ["Bảo", "2026-02-10", true, "Bảo", "Tổ cũ"],
    ["Bảo", "2026-09-30", true, "Bảo", "Tổ 1"],
    ["Bảo", "2026-11-15", true, "Bảo", "Tổ 1"],
    ["Lan", "2026-05-10", true, "Lan", "Tổ 1"],
    ["Lan", "2026-01-01", true, "Lan", "Tổ 1"],
    ["Lan", "2026-08-01", true, "Lan", "Tổ 2"],
    ["Nguyễn Thị Hương", "", true, "Nguyễn Thị Hương", "Tổ 2"],
    ["Người lạ", "2026-12-01", false, "Người lạ", ""],
    ["", "2026-12-01", false, "", ""],
  ];
  it.each(rows)("%s @ %s", (rawName, ymd, known, name, team) => {
    const out = resolve(rawName, ymd);
    expect(out.known).toBe(known);
    expect(out.name).toBe(name);
    expect(out.team).toBe(team);
  });

  it("trả memberId của người có memberships", () => {
    expect(resolve("Nguyễn Thị Hương", "2026-12-01").memberId).toBe("huong");
    expect(resolve("Bảo", "2026-09-30").memberId).toBe("bao");
  });
});

describe("buildTeamTimeline — hai trường hợp phụ dưới bảng", () => {
  it("roster không có memberships: tổ hiện tại cho mọi ngày", () => {
    const out = resolve("Nguyễn Thị Hương", "2026-06-01", { version: 1, teams: R.teams });
    expect(out).toMatchObject({ known: true, team: "Tổ 2" });
  });

  it("người đang làm trùng tên người đã nghỉ: người đang làm thắng", () => {
    const roster = {
      ...R,
      teams: [
        ...R.teams.slice(0, 1),
        {
          id: "t2",
          name: "Tổ 2",
          members: [
            ...R.teams[1].members,
            { id: "bao-moi", name: "Bảo" },
          ],
        },
      ],
    };
    const out = resolve("Bảo", "2026-02-10", roster);
    expect(out.team).toBe("Tổ 2");
  });

  it("không ném lỗi với dữ liệu xấu", () => {
    expect(() => buildTeamTimeline(null)).not.toThrow();
    expect(() => buildTeamTimeline({ version: 1 })).not.toThrow();
    const out = resolveTeamMember(buildTeamTimeline(null), "Lan", "2026-01-01");
    expect(out).toEqual({ known: false, name: "Lan", team: "", memberId: "", countOnly: false });
  });
});

describe("periodsOfMember", () => {
  it("người có memberships: periods cũ trước", () => {
    expect(periodsOfMember(R, "huong")).toEqual([
      { teamId: "t1", team: "Tổ 1", from: null, to: "2026-11-30" },
      { teamId: "t2", team: "Tổ 2", from: "2026-12-01", to: null },
    ]);
  });

  it("người không có period: một period của tổ hiện tại, from/to null", () => {
    expect(periodsOfMember(R, "minh")).toEqual([
      { teamId: "t1", team: "Tổ 1", from: null, to: null },
    ]);
  });

  it("memberId không có trong roster: mảng rỗng", () => {
    expect(periodsOfMember(R, "khong-co")).toEqual([]);
  });
});

describe("lastDayOfMonth", () => {
  it("tháng thường và năm nhuận", () => {
    expect(lastDayOfMonth("2026-11")).toBe("2026-11-30");
    expect(lastDayOfMonth("2028-02")).toBe("2028-02-29");
  });

  it("không phải yyyy-mm: chuỗi rỗng", () => {
    expect(lastDayOfMonth("")).toBe("");
    expect(lastDayOfMonth("2026-1")).toBe("");
    expect(lastDayOfMonth("abc")).toBe("");
  });
});

// Fixture M của design 3.3 (spec team-roster-manager-dates).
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

describe("resolveTeamMember — countOnly của design 3.3 (manager-dates)", () => {
  const rows = [
    ["Phạm Văn Sơn", "2026-11-15", "Tổ 1", false],
    ["Phạm Văn Sơn", "2026-12-01", "Ban quản lý", true],
    ["pham van son", "", "Ban quản lý", true],
    ["Đặng Thu Hà", "2026-12-01", "Tổ 1", false],
    ["Bình", "2026-03-01", "Quản lý cũ", true],
    ["Bình", "2026-08-01", "Quản lý cũ", true],
    ["Người lạ", "2026-12-01", "", false],
  ];
  it.each(rows)("%s @ %s → %s countOnly=%s", (rawName, ymd, team, countOnly) => {
    const out = resolve(rawName, ymd, M);
    expect(out.team).toBe(team);
    expect(out.countOnly).toBe(countOnly);
  });

  it("roster không có memberships: tra kind theo tên tổ (period không có teamId)", () => {
    const out = resolve("Phạm Văn Sơn", "2026-11-15", { version: 1, teams: M.teams });
    expect(out.team).toBe("Ban quản lý");
    expect(out.countOnly).toBe(true);
  });

  it("bảng cũ của spec gốc giữ nguyên kết quả và có countOnly false", () => {
    for (const [rawName, ymd] of [
      ["Nguyễn Thị Hương", "2026-11-30"],
      ["Nguyễn Thị Hương", "2026-12-01"],
      ["Bảo", "2026-02-10"],
      ["Lan", "2026-08-01"],
      ["Người lạ", "2026-12-01"],
    ]) {
      expect(resolve(rawName, ymd).countOnly).toBe(false);
    }
  });
});
