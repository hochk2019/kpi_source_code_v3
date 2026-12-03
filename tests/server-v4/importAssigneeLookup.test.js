import { describe, expect, it, vi } from "vitest";
import { createImportAssigneeLookup } from "../../server-v4/src/modules/declarations/importAssigneeLookup.ts";

// Dữ liệu giả theo tasks.md B1: MST 0999000011 có giai đoạn 2026-01-01..2026-06-30
// Hương (nhập) / Minh (xuất) thuộc "Tổ 1"; MST 0999000012 không có trong bảng gán.
const ASSIGNMENT_ROWS = [
  {
    mst: "0999000011",
    company: "Công ty A",
    person_import: "Nguyễn Thị Hương",
    person_export: "Trần Văn Minh",
    team: "Tổ cũ trên giai đoạn",
    effective_from: "2026-01-01",
    effective_to: "2026-06-30",
  },
  {
    // Dòng thiếu MST phải bị làm sạch bỏ qua (sanitize của MstAssignmentsRepository).
    person_import: "Không MST",
    effective_from: "2026-01-01",
    effective_to: "",
  },
];

const ROSTER = {
  version: 1,
  teams: [
    {
      id: "team-1",
      name: "Tổ 1",
      members: [
        { id: "m1", name: "Nguyễn Thị Hương" },
        { id: "m2", name: "Trần Văn Minh" },
      ],
    },
  ],
};

function makeReaders({ assignmentRows = ASSIGNMENT_ROWS, roster = ROSTER } = {}) {
  return {
    mstAssignmentsReader: {
      getSourceKind: () => "relational-store",
      getHotPathKeys: () => [],
      getLegacyDbFile: () => null,
      readMstAssignmentRows: vi.fn(async () => assignmentRows),
    },
    teamsReader: {
      getSourceKind: () => "relational-store",
      getHotPathKeys: () => [],
      getLegacyDbFile: () => null,
      readTeamRoster: vi.fn(async () => roster),
    },
  };
}

describe("createImportAssigneeLookup", () => {
  it("resolves the import person inside the period, team taken from the roster", async () => {
    const { mstAssignmentsReader, teamsReader } = makeReaders();
    const lookup = await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    const hit = lookup.resolve({ mst: "0999000011", declaredAt: "2026-03-01", isExport: false });
    // Tổ theo roster (Tổ 1) thắng tổ ghi trên giai đoạn khi người đó có trong danh sách Tổ đội.
    expect(hit).toMatchObject({ staff: "Nguyễn Thị Hương", team: "Tổ 1", reason: "ok" });
  });

  it("resolves the export person of an export declaration", async () => {
    const { mstAssignmentsReader, teamsReader } = makeReaders();
    const lookup = await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    const hit = lookup.resolve({ mst: "0999000011", declaredAt: "2026-03-01", isExport: true });
    expect(hit).toMatchObject({ staff: "Trần Văn Minh", team: "Tổ 1" });
  });

  it("falls back to the period team when the person is not in the roster", async () => {
    const { mstAssignmentsReader, teamsReader } = makeReaders({ roster: { version: 1, teams: [] } });
    const lookup = await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    const hit = lookup.resolve({ mst: "0999000011", declaredAt: "2026-03-01", isExport: false });
    expect(hit).toMatchObject({ staff: "Nguyễn Thị Hương", team: "Tổ cũ trên giai đoạn" });
  });

  it("returns an empty assignee outside every period and for unknown MSTs", async () => {
    const { mstAssignmentsReader, teamsReader } = makeReaders();
    const lookup = await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    expect(lookup.resolve({ mst: "0999000011", declaredAt: "2026-09-01", isExport: false })).toMatchObject({
      staff: "",
      reason: "no_period",
    });
    expect(lookup.resolve({ mst: "0999000012", declaredAt: "2026-03-01", isExport: false })).toMatchObject({
      staff: "",
      reason: "unknown_mst",
    });
  });

  it("isKnown is true only for MSTs that have a period row", async () => {
    const { mstAssignmentsReader, teamsReader } = makeReaders();
    const lookup = await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    expect(lookup.isKnown("0999000011")).toBe(true);
    expect(lookup.isKnown("0999000012")).toBe(false);
    expect(lookup.isKnown("")).toBe(false);
  });

  it("load() reads assignments and roster once through the readers", async () => {
    const { mstAssignmentsReader, teamsReader } = makeReaders();
    await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    expect(mstAssignmentsReader.readMstAssignmentRows).toHaveBeenCalledTimes(1);
    expect(teamsReader.readTeamRoster).toHaveBeenCalledTimes(1);
  });

  it("does not swallow a failing read: load() rejects with the same error", async () => {
    const failure = new Error("database down");
    const { mstAssignmentsReader, teamsReader } = makeReaders();
    mstAssignmentsReader.readMstAssignmentRows.mockRejectedValueOnce(failure);
    await expect(createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load()).rejects.toBe(failure);
  });
});
// Hai hang dau cua bang design 5.6: to cua ngay to khai thang to hien tai.
const ROSTER_WITH_MEMBERSHIPS = {
  version: 1,
  teams: [
    { id: "team-t1", name: "Tổ 1", members: [{ id: "minh", name: "Trần Văn Minh" }] },
    {
      id: "team-t2",
      name: "Tổ 2",
      members: [
        { id: "huong", name: "Nguyễn Thị Hương", aliases: ["Huong NT"] },
        { id: "lan", name: "Lan" },
      ],
    },
  ],
  memberships: [
    { memberId: "huong", teamId: "team-t1", from: null, to: "2026-11-30" },
    { memberId: "huong", teamId: "team-t2", from: "2026-12-01", to: null },
  ],
};

const ASSIGNMENT_2026 = [
  {
    mst: "0999000011",
    company: "Công ty A",
    person_import: "Nguyễn Thị Hương",
    person_export: "Trần Văn Minh",
    team: "Tổ 1",
    effective_from: "2026-01-01",
    effective_to: "2026-12-31",
  },
];

describe("createImportAssigneeLookup — đóng dấu tổ theo ngày tờ khai (design 5.6)", () => {
  function makeTimelineReaders() {
    return makeReaders({ assignmentRows: ASSIGNMENT_2026, roster: ROSTER_WITH_MEMBERSHIPS });
  }

  it("ngày 2026-11-20: Hương còn ở Tổ 1", async () => {
    const { mstAssignmentsReader, teamsReader } = makeTimelineReaders();
    const lookup = await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    const hit = lookup.resolve({ mst: "0999000011", declaredAt: "2026-11-20", isExport: false });
    expect(hit).toMatchObject({ staff: "Nguyễn Thị Hương", team: "Tổ 1" });
  });

  it("ngày 2026-12-05: Hương đã sang Tổ 2", async () => {
    const { mstAssignmentsReader, teamsReader } = makeTimelineReaders();
    const lookup = await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    const hit = lookup.resolve({ mst: "0999000011", declaredAt: "2026-12-05", isExport: false });
    expect(hit).toMatchObject({ staff: "Nguyễn Thị Hương", team: "Tổ 2" });
  });

  it("canonicalStaff resolve alias về tên chuẩn và tổ của ngày; người lạ trả rỗng", async () => {
    const { mstAssignmentsReader, teamsReader } = makeTimelineReaders();
    const lookup = await createImportAssigneeLookup(mstAssignmentsReader, teamsReader).load();
    expect(lookup.canonicalStaff("huong nt", "2026-12-05")).toEqual({ name: "Nguyễn Thị Hương", team: "Tổ 2" });
    expect(lookup.canonicalStaff("huong nt", "2026-11-20")).toEqual({ name: "Nguyễn Thị Hương", team: "Tổ 1" });
    expect(lookup.canonicalStaff("Người lạ", "2026-12-05")).toEqual({ name: "", team: "" });
  });
});
