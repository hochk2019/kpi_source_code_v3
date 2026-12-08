import { describe, expect, it } from "vitest";

import { buildTeamsOverview } from "../../server-v4/src/modules/teams/teamsOverview.ts";

// Fixture R của design mục 3, thêm lead 'minh' ở t1 theo đúng mục 5.3.
const R = {
  version: 1,
  teams: [
    { id: "t1", name: "Tổ 1", leadMemberId: "minh", members: [{ id: "minh", name: "Trần Văn Minh" }] },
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

const base = {
  roster: R,
  runningMst: [],
  staffCounts: [],
  accounts: null,
};

const overview = (overrides) => buildTeamsOverview({ ...base, ...overrides });

describe("buildTeamsOverview — bảng của design mục 5.3", () => {
  it("mstByMember đếm mã số thuế khác nhau theo người, qua cả tên gọi khác", () => {
    const out = overview({
      runningMst: [
        { taxCode: "0101", personImport: "Trần Văn Minh", personExport: "Trần Văn Minh" },
        { taxCode: "0102", personImport: "huong nt", personExport: "Lan" },
        { taxCode: "0103", personImport: "Bảo", personExport: "" },
        { taxCode: "0104", personImport: "Ai Đó", personExport: "Bảo" },
      ],
    });
    expect(out.mstByMember).toEqual({ minh: 1, huong: 1, lan: 1, bao: 2 });
    expect(out.attention.departedWithMst).toEqual([{ memberId: "bao", name: "Bảo", mst: 2 }]);
    expect(out.attention.unknownMstStaff).toEqual([{ name: "Ai Đó", mst: 1 }]);
  });

  it("unknownStaff: tên không thuộc về ai, nhiều tờ khai đứng trước; người đã nghỉ vẫn tính là đã biết", () => {
    const out = overview({
      staffCounts: [
        { name: "Linh", declarations: 5, lastDate: "2026-11-20" },
        { name: "Huong NT", declarations: 3, lastDate: "2026-12-01" },
        { name: "Bảo", declarations: 2, lastDate: "2026-09-01" },
        { name: "Hà Bé", declarations: 7, lastDate: "2026-12-02" },
      ],
    });
    expect(out.attention.unknownStaff).toEqual([
      { name: "Hà Bé", declarations: 7, lastDate: "2026-12-02" },
      { name: "Linh", declarations: 5, lastDate: "2026-11-20" },
    ]);
  });

  it("teamsWithoutLead: tổ có người mà chưa có trưởng tổ", () => {
    const out = overview({});
    expect(out.attention.teamsWithoutLead).toEqual([{ teamId: "t2", name: "Tổ 2" }]);
  });

  it("accounts: accountByMember theo memberId; membersWithoutAccount theo thứ tự tài liệu", () => {
    const out = overview({ accounts: [{ username: "minh.tv", memberId: "minh" }] });
    expect(out.accountByMember).toEqual({ minh: "minh.tv" });
    expect(out.attention.membersWithoutAccount).toEqual([
      { memberId: "huong", name: "Nguyễn Thị Hương" },
      { memberId: "lan", name: "Lan" },
    ]);
  });

  it("accounts null: không xem được tài khoản → accountByMember null, membersWithoutAccount rỗng", () => {
    const out = overview({ accounts: null });
    expect(out.accountByMember).toBeNull();
    expect(out.attention.membersWithoutAccount).toEqual([]);
  });

  it("một mã số thuế ghi cùng người ở cả hai chiều chỉ đếm một lần", () => {
    const out = overview({
      runningMst: [{ taxCode: "0101", personImport: "Trần Văn Minh", personExport: "TRẦN VĂN MINH" }],
    });
    expect(out.mstByMember).toEqual({ minh: 1 });
  });

  it("không sửa đầu vào", () => {
    const input = {
      roster: R,
      runningMst: Object.freeze([{ taxCode: "0101", personImport: "Trần Văn Minh", personExport: "" }]),
      staffCounts: Object.freeze([]),
      accounts: null,
    };
    expect(() => buildTeamsOverview(input)).not.toThrow();
  });
});

describe('buildTeamsOverview — nhóm quản lý (manager-dates 3.2)', () => {
  it('teamsWithoutLead bỏ qua nhóm quản lý dù nhóm có người và không có lead', () => {
    const out = overview({
      roster: {
        ...R,
        teams: [
          { id: 'team-ban-quan-ly', name: 'Ban quản lý', kind: 'management', members: [{ id: 'son', name: 'Sơn' }] },
          ...R.teams,
        ],
      },
    });
    const ids = out.attention.teamsWithoutLead.map((t) => t.teamId);
    expect(ids).not.toContain('team-ban-quan-ly');
    expect(ids).toContain('t2');
  });
});
