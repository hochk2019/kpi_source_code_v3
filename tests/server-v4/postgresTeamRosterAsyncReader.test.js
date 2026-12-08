import { describe, expect, it, vi } from "vitest";

import { LEGACY_BUSINESS_HOT_PATH_KEYS } from "../../server-v4/src/persistence/businessSnapshotReader.ts";
import { PostgresTeamRosterAsyncReader } from "../../server-v4/src/modules/teams/postgresTeamRosterAsyncReader.ts";
import { rowsToRosterState } from "../../server-v4/src/modules/teams/postgresTeamCommandsStore.ts";

describe("server-v4 postgres team roster async reader", () => {
  it("maps the relational roster snapshot onto the legacy-compatible team roster shape", async () => {
    const fallbackReader = createFallbackReader({
      version: 1,
      teams: [{ name: "Blob Team", members: [{ name: "Blob User" }] }],
    });
    const pool = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ id: "team-row-1", legacy_team_id: "team-blue-team", name: "Blue Team" }],
        })
        .mockResolvedValueOnce({
          rows: [
            { team_id: "team-row-1", legacy_member_id: "team-blue-team-lan", full_name: "Lan", notes: "" },
            { team_id: "team-row-1", legacy_member_id: "custom-member", full_name: "Minh", notes: "Lead" },
          ],
        }),
    };
    const reader = new PostgresTeamRosterAsyncReader(fallbackReader, pool, {
      sourceKind: "dual-write",
    });

    await expect(reader.readTeamRoster()).resolves.toEqual({
      version: 1,
      teams: [
        {
          id: "team-blue-team",
          name: "Blue Team",
          members: [
            { id: "team-blue-team-lan", name: "Lan" },
            { id: "custom-member", name: "Minh", notes: "Lead" },
          ],
        },
      ],
    });
    // Design 5.1: 2 base queries + 4 extras of migration 020 (which this mock does not answer,
    // so the reader falls back to the base document within the same read).
    expect(pool.query).toHaveBeenCalledTimes(6);
    expect(fallbackReader.readTeamRoster).not.toHaveBeenCalled();
  });

  it("returns an empty canonical roster in relational-store mode when postgres has no active team rows", async () => {
    const fallbackReader = createFallbackReader({
      version: 1,
      teams: [{ name: "Legacy Team", members: [{ name: "Legacy User" }] }],
    });
    const pool = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
    };
    const reader = new PostgresTeamRosterAsyncReader(fallbackReader, pool, {
      sourceKind: "relational-store",
    });

    await expect(reader.readTeamRoster()).resolves.toEqual({
      version: 1,
      teams: [],
    });
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(fallbackReader.readTeamRoster).not.toHaveBeenCalled();
  });

  it("falls back to the compatibility reader in dual-write mode when postgres has no active team rows", async () => {
    const fallbackRoster = {
      version: 1,
      teams: [{ name: "Typed Blue Team", members: [{ name: "Lan" }] }],
    };
    const fallbackReader = createFallbackReader(fallbackRoster);
    const pool = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
    };
    const reader = new PostgresTeamRosterAsyncReader(fallbackReader, pool, {
      sourceKind: "dual-write",
    });

    await expect(reader.readTeamRoster()).resolves.toEqual(fallbackRoster);
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(fallbackReader.readTeamRoster).toHaveBeenCalledTimes(1);
  });

  it("falls back to the SQLite compatibility reader when the relational roster query fails", async () => {
    const fallbackRoster = {
      version: 1,
      teams: [{ name: "Typed Blue Team", members: [{ name: "Lan" }] }],
    };
    const fallbackReader = createFallbackReader(fallbackRoster);
    const pool = {
      query: vi.fn(async () => {
        throw new Error("connection refused");
      }),
    };
    const reader = new PostgresTeamRosterAsyncReader(fallbackReader, pool);

    await expect(reader.readTeamRoster()).resolves.toEqual(fallbackRoster);
    expect(fallbackReader.readTeamRoster).toHaveBeenCalledTimes(1);
  });
});

function createFallbackReader(roster) {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readTeamRoster: vi.fn(async () => roster),
  };
}

describe("server-v4 postgres team roster async reader: extras of migration 020", () => {
  const baseTeamRows = [{ id: "tr1", legacy_team_id: "team-one", name: "Tổ 1" }];
  const baseMemberRows = [
    { team_id: "tr1", legacy_member_id: "mem-lan", full_name: "Lan", notes: "" },
  ];
  const extraTeamRows = [
    { id: "tr1", legacy_team_id: "team-one", lead_member_key: "mem-lan", active: 1, name: "Tổ 1" },
    { id: "tr2", legacy_team_id: "team-two", lead_member_key: "", active: 1, name: "Tổ 2" },
    { id: "tr3", legacy_team_id: "team-old", lead_member_key: "", active: 0, name: "Tổ cũ" },
  ];
  const extraMemberRows = [
    { id: "mr1", legacy_member_id: "mem-lan", team_id: "tr1", full_name: "Lan", notes: "", aliases: ["lan nt"], active: 1, left_on: null },
    { id: "mr2", legacy_member_id: "mem-minh", team_id: "tr2", full_name: "Minh", notes: "ghi chú", aliases: [], active: 1, left_on: null },
    { id: "mr3", legacy_member_id: "mem-huong", team_id: "tr1", full_name: "Hương", notes: "", aliases: [], active: 0, left_on: "2026-01-10" },
  ];
  const membershipRows = [
    { member_id: "mr1", team_id: "tr1", from_day: null, to_day: null },
    { member_id: "mr3", team_id: "tr3", from_day: "2025-06-01", to_day: "2025-12-31" },
    { member_id: "mr3", team_id: "tr1", from_day: "2026-01-01", to_day: "2026-01-09" },
  ];

  function routedPool(handler) {
    return {
      query: vi.fn(async (sql) => {
        const text = String(sql);
        const result = handler(text);
        if (result instanceof Error) throw result;
        return result;
      }),
    };
  }

  function routeAll(text) {
    if (text.includes("team_events")) return { rows: [{ revision: 7 }] };
    if (text.includes("team_memberships")) return { rows: membershipRows };
    if (text.includes("lead_member_key")) return { rows: extraTeamRows };
    if (text.includes("aliases")) return { rows: extraMemberRows };
    if (text.includes("FROM team_members")) return { rows: baseMemberRows };
    if (text.includes("FROM teams")) return { rows: baseTeamRows };
    return new Error("unexpected sql: " + text);
  }

  it("returns the extended document with revision, leadMemberId, aliases, departed, formerTeams and memberships when the extras answer", async () => {
    const fallbackReader = createFallbackReader({ version: 1, teams: [] });
    const reader = new PostgresTeamRosterAsyncReader(fallbackReader, routedPool(routeAll));

    const document = await reader.readTeamRoster();

    expect(document).toEqual({
      version: 1,
      revision: 7,
      teams: [
        {
          id: "team-one",
          name: "Tổ 1",
          leadMemberId: "mem-lan",
          members: [{ id: "mem-lan", name: "Lan", aliases: ["lan nt"] }],
        },
        {
          id: "team-two",
          name: "Tổ 2",
          members: [{ id: "mem-minh", name: "Minh", notes: "ghi chú" }],
        },
      ],
      departed: [{ id: "mem-huong", name: "Hương", leftOn: "2026-01-10", lastTeamId: "team-one" }],
      formerTeams: [{ id: "team-old", name: "Tổ cũ" }],
      memberships: [
        { memberId: "mem-lan", teamId: "team-one", from: null, to: null },
        { memberId: "mem-huong", teamId: "team-old", from: "2025-06-01", to: "2025-12-31" },
        { memberId: "mem-huong", teamId: "team-one", from: "2026-01-01", to: "2026-01-09" },
      ],
    });
    expect(fallbackReader.readTeamRoster).not.toHaveBeenCalled();
  });

  it("returns exactly today's document when an extra query throws", async () => {
    const fallbackReader = createFallbackReader({ version: 1, teams: [] });
    const pool = routedPool((text) => {
      if (text.includes("team_memberships")) return new Error('relation "team_memberships" does not exist');
      return routeAll(text);
    });
    const reader = new PostgresTeamRosterAsyncReader(fallbackReader, pool);

    await expect(reader.readTeamRoster()).resolves.toEqual({
      version: 1,
      teams: [{ id: "team-one", name: "Tổ 1", members: [{ id: "mem-lan", name: "Lan" }] }],
    });
    expect(fallbackReader.readTeamRoster).not.toHaveBeenCalled();
  });

  it("does not list an inactive member inside teams[].members", async () => {
    const fallbackReader = createFallbackReader({ version: 1, teams: [] });
    const reader = new PostgresTeamRosterAsyncReader(fallbackReader, routedPool(routeAll));

    const document = await reader.readTeamRoster();

    const everyMember = document.teams.flatMap((team) => team.members);
    expect(everyMember.some((member) => member.name === "Hương")).toBe(false);
    expect(document.departed).toEqual([
      { id: "mem-huong", name: "Hương", leftOn: "2026-01-10", lastTeamId: "team-one" },
    ]);
  });
});

describe("rowsToRosterState", () => {
  it("maps row ids to legacy ids and normalizes flags, aliases and dates", () => {
    const state = rowsToRosterState({
      teams: [
        { id: "tr1", legacy_team_id: "team-one", lead_member_key: "mem-lan", active: 1, name: "Tổ 1" },
        { id: "tr2", legacy_team_id: "team-old", lead_member_key: "", active: 0, name: "Tổ cũ" },
      ],
      members: [
        { id: "mr1", legacy_member_id: "mem-lan", team_id: "tr1", full_name: "Lan", notes: "n", aliases: ["lan nt"], active: 1, left_on: null },
        { id: "mr2", legacy_member_id: "mem-huong", team_id: "tr1", full_name: "Hương", notes: "", aliases: [], active: 0, left_on: "2026-01-10" },
      ],
      memberships: [{ member_id: "mr2", team_id: "tr2", from_day: "2025-06-01", to_day: null }],
    });

    expect(state).toEqual({
      teams: [
        { id: "team-one", name: "Tổ 1", active: true, leadMemberId: "mem-lan", kind: "team" },
        { id: "team-old", name: "Tổ cũ", active: false, leadMemberId: null, kind: "team" },
      ],
      members: [
        { id: "mem-lan", name: "Lan", notes: "n", aliases: ["lan nt"], active: true, teamId: "team-one", leftOn: null },
        { id: "mem-huong", name: "Hương", notes: "", aliases: [], active: false, teamId: "team-one", leftOn: "2026-01-10" },
      ],
      memberships: [{ memberId: "mem-huong", teamId: "team-old", from: "2025-06-01", to: null }],
    });
  });

  it("skips memberships whose row ids do not resolve and members without a resolvable team", () => {
    const state = rowsToRosterState({
      teams: [{ id: "tr1", legacy_team_id: "team-one", lead_member_key: "", active: 1, name: "Tổ 1" }],
      members: [
        { id: "mr1", legacy_member_id: "mem-lan", team_id: "tr1", full_name: "Lan", notes: "", aliases: [], active: 1, left_on: null },
        { id: "mr2", legacy_member_id: "mem-lost", team_id: "tr-unknown", full_name: "Lạc", notes: "", aliases: [], active: 1, left_on: null },
      ],
      memberships: [
        { member_id: "mr1", team_id: "tr-unknown", from_day: null, to_day: null },
        { member_id: "mr-unknown", team_id: "tr1", from_day: null, to_day: null },
        { member_id: "mr1", team_id: "tr1", from_day: "2025-01-01", to_day: null },
      ],
    });

    expect(state.members).toEqual([
      { id: "mem-lan", name: "Lan", notes: "", aliases: [], active: true, teamId: "team-one", leftOn: null },
    ]);
    expect(state.memberships).toEqual([{ memberId: "mem-lan", teamId: "team-one", from: "2025-01-01", to: null }]);
  });

  it("treats empty input as an empty state", () => {
    expect(rowsToRosterState({ teams: [], members: [], memberships: [] })).toEqual({
      teams: [],
      members: [],
      memberships: [],
    });
  });

  it("falls back to the row id when the legacy id is empty and ignores non-array aliases", () => {
    const state = rowsToRosterState({
      teams: [{ id: "tr1", legacy_team_id: "", lead_member_key: "", active: 1, name: "Tổ 1" }],
      members: [
        { id: "mr1", legacy_member_id: "", team_id: "tr1", full_name: "Lan", notes: "", aliases: "không-phải-mảng", active: 1, left_on: null },
      ],
      memberships: [],
    });

    expect(state.teams[0].id).toBe("tr1");
    expect(state.members[0]).toEqual({
      id: "mr1",
      name: "Lan",
      notes: "",
      aliases: [],
      active: true,
      teamId: "tr1",
      leftOn: null,
    });
  });
});

describe('postgres team roster async reader — kind nhóm quản lý (manager-dates 3.2)', () => {
  it('giữ kind management từ dòng teams qua snapshot', async () => {
    const fallbackReader = createFallbackReader({ version: 1, teams: [] });
    const pool = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ id: 'team-row-9', legacy_team_id: 'team-ban-quan-ly', name: 'Ban quản lý', kind: 'management' }],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const reader = new PostgresTeamRosterAsyncReader(fallbackReader, pool, { sourceKind: 'dual-write' });
    const roster = await reader.readTeamRoster();
    expect(roster.teams[0].kind).toBe('management');
  });
});
