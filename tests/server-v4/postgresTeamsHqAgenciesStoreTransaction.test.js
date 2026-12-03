import { describe, expect, it, vi } from 'vitest';
import { PostgresHqAgenciesStore } from '../../server-v4/src/modules/hq-agencies/postgresHqAgenciesStore.ts';
import { matchRosterRowIds, PostgresTeamsStore } from '../../server-v4/src/modules/teams/postgresTeamsStore.ts';

const WRITE_OR_TX = /^\s*(BEGIN|COMMIT|ROLLBACK|INSERT|UPDATE|DELETE)\b/i;

function createFakePool({ failOnClientQuery = null, teamRows = null, memberRows = null } = {}) {
  const clientLog = [];
  const poolLog = [];
  const state = { released: 0, connects: 0, clientQueries: 0 };
  const client = {
    query: async (sql) => {
      clientLog.push(`${sql}`.trim().split(/\s+/)[0].toUpperCase());
      state.clientQueries += 1;
      if (failOnClientQuery !== null && state.clientQueries === failOnClientQuery) {
        throw new Error('client boom');
      }
      // v4-save-paths 7.1: writeRoster đọc các dòng đang có để dùng lại mã dòng.
      if (teamRows && /^\s*SELECT[\s\S]*FROM teams\b/i.test(sql)) return { rows: teamRows, rowCount: teamRows.length };
      if (memberRows && /^\s*SELECT[\s\S]*FROM team_members\b/i.test(sql)) return { rows: memberRows, rowCount: memberRows.length };
      return { rows: [{ id: '00000000-0000-0000-0000-000000000001' }], rowCount: 1 };
    },
    release: () => {
      state.released += 1;
    },
  };
  const pool = {
    query: async (sql) => {
      poolLog.push(`${sql}`);
      return { rows: [], rowCount: 0 };
    },
    connect: async () => {
      state.connects += 1;
      return client;
    },
  };
  return { pool, clientLog, poolLog, state };
}

function poolWrites(poolLog) {
  return poolLog.filter((sql) => WRITE_OR_TX.test(sql));
}

const roster = {
  version: 1,
  teams: [
    {
      id: 'team-a',
      name: 'Team A',
      members: [
        { id: 'm-1', name: 'An' },
        { id: 'm-2', name: 'Binh' },
      ],
    },
  ],
};

const binding = {
  mst: '0101234567',
  company: 'Cong ty A',
  agents: ['Dai ly 1', 'Dai ly 2'],
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const history = [
  {
    type: 'updated',
    field: 'agents',
    from: [],
    to: ['Dai ly 1', 'Dai ly 2'],
    actor: 'tester',
    timestamp: '2026-01-01T00:00:00.000Z',
  },
];

describe('PostgresTeamsStore transactions (RV-28)', () => {
  it('writeRoster: BEGIN, ghi, COMMIT trên cùng một client rồi release', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool({ teamRows: [], memberRows: [] });
    const store = new PostgresTeamsStore(pool);

    const result = await store.writeRoster(roster);

    expect(result.teams).toHaveLength(1);
    // đổi có chủ đích: v4-save-paths 7.1 (khóa, đọc dòng đang có, upsert tổ rồi nhân viên, sau đó mới xóa dòng thừa)
    // đổi có chủ đích: v4-save-paths 8.7 (sau khi lưu Tổ đội: khóa gán MST, đọc nhân viên, đọc dòng gán, rồi mới COMMIT)
    expect(clientLog).toEqual(['BEGIN', 'SELECT', 'SELECT', 'SELECT', 'INSERT', 'INSERT', 'INSERT', 'DELETE', 'DELETE', 'SELECT', 'SELECT', 'SELECT', 'COMMIT']);
    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('writeRoster: lỗi ở INSERT member → ROLLBACK, không COMMIT, release', async () => {
    // đổi có chủ đích: v4-save-paths 7.1. 1 BEGIN, 2 khóa, 3-4 SELECT, 5 INSERT team, 6 INSERT member đầu tiên
    const { pool, clientLog, poolLog, state } = createFakePool({ failOnClientQuery: 6, teamRows: [], memberRows: [] });
    const store = new PostgresTeamsStore(pool);

    await expect(store.writeRoster(roster)).rejects.toThrow('client boom');

    expect(clientLog).toEqual(['BEGIN', 'SELECT', 'SELECT', 'SELECT', 'INSERT', 'INSERT', 'ROLLBACK']);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });
});

describe('PostgresHqAgenciesStore transactions (RV-28)', () => {
  it('upsertBinding: BEGIN, ghi, COMMIT trên cùng một client rồi release', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool();
    const store = new PostgresHqAgenciesStore(pool);

    const result = await store.upsertBinding(binding, history);

    expect(result.mst).toBe(binding.mst);
    expect(clientLog).toEqual(['BEGIN', 'INSERT', 'DELETE', 'INSERT', 'INSERT', 'INSERT', 'COMMIT']);
    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('upsertBinding: lỗi ở INSERT agent → ROLLBACK, không COMMIT, release', async () => {
    // 1 BEGIN, 2 UPSERT, 3 DELETE agents, 4 INSERT agent đầu tiên
    const { pool, clientLog, poolLog, state } = createFakePool({ failOnClientQuery: 4 });
    const store = new PostgresHqAgenciesStore(pool);

    await expect(store.upsertBinding(binding, history)).rejects.toThrow('client boom');

    expect(clientLog).toEqual(['BEGIN', 'INSERT', 'DELETE', 'INSERT', 'ROLLBACK']);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('deleteBinding: BEGIN, SELECT, INSERT event, DELETE, COMMIT trên cùng một client', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool();
    const store = new PostgresHqAgenciesStore(pool);

    await store.deleteBinding(binding.mst, history);

    expect(clientLog).toEqual(['BEGIN', 'SELECT', 'INSERT', 'DELETE', 'COMMIT']);
    expect(state.connects).toBe(1);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });

  it('deleteBinding: lỗi ở DELETE → ROLLBACK, không COMMIT, release', async () => {
    const { pool, clientLog, poolLog, state } = createFakePool({ failOnClientQuery: 4 });
    const store = new PostgresHqAgenciesStore(pool);

    await expect(store.deleteBinding(binding.mst, history)).rejects.toThrow('client boom');

    expect(clientLog).toEqual(['BEGIN', 'SELECT', 'INSERT', 'DELETE', 'ROLLBACK']);
    expect(state.released).toBe(1);
    expect(poolWrites(poolLog)).toEqual([]);
  });
});

// v4-save-paths 7.1 (sửa 1.19): lưu Tổ đội dùng lại mã dòng theo mã cũ để liên kết gán MST không bị đứt.
describe('PostgresTeamsStore.writeRoster giữ mã dòng (v4-save-paths 7.1)', () => {
  function createRecordingPool({ teamRows = [], memberRows = [] } = {}) {
    const log = [];
    const query = async (sql, params) => {
      log.push({ sql: `${sql}`, params });
      if (/^\s*SELECT[\s\S]*FROM teams\b/i.test(sql)) return { rows: teamRows };
      if (/^\s*SELECT[\s\S]*FROM team_members\b/i.test(sql)) return { rows: memberRows };
      return { rows: [], rowCount: 1 };
    };
    return { log, pool: { query, connect: async () => ({ query, release() {} }) } };
  }
  const inTransaction = (log) => log.slice(log.findIndex((call) => call.sql === 'BEGIN'));

  it('dùng lại mã dòng, upsert theo id, chỉ xóa dòng không còn trong roster', async () => {
    const { pool, log } = createRecordingPool({
      teamRows: [{ id: 'row-t1', legacy_team_id: 'team-a' }, { id: 'row-t9', legacy_team_id: 'team-cu' }],
      memberRows: [
        { id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1', full_name: 'An' },
        { id: 'row-m9', team_id: 'row-t9', legacy_member_id: 'm-9', full_name: 'Cũ' },
      ],
    });

    await new PostgresTeamsStore(pool).writeRoster(roster);

    const calls = inTransaction(log);
    expect(calls[1].sql).toBe("SELECT pg_advisory_xact_lock(hashtext('team_roster'))");
    const teamUpsert = calls.find((call) => /^INSERT INTO teams\b/.test(call.sql));
    expect(teamUpsert.sql).toContain('ON CONFLICT (id) DO UPDATE SET');
    expect(teamUpsert.params.slice(0, 4)).toEqual(['row-t1', 'active', 'team-a', 'Team A']);
    const memberUpserts = calls.filter((call) => /^INSERT INTO team_members\b/.test(call.sql));
    expect(memberUpserts[0].sql).toContain('ON CONFLICT (id) DO UPDATE SET team_id = EXCLUDED.team_id');
    expect(memberUpserts.map((call) => call.params.slice(0, 5))).toEqual([
      ['row-m1', 'row-t1', 'active', 'm-1', 'An'],
      [expect.stringMatching(/^[0-9a-f-]{36}$/), 'row-t1', 'active', 'm-2', 'Binh'],
    ]);
    const newMemberId = memberUpserts[1].params[0];

    const deleteMembers = calls.find((call) => /^DELETE FROM team_members\b/.test(call.sql));
    const deleteTeams = calls.find((call) => /^DELETE FROM teams\b/.test(call.sql));
    expect(deleteMembers.sql).toBe('DELETE FROM team_members WHERE snapshot_key = $2 AND active = 1 AND NOT (id = ANY($1::text[]))');
    expect(deleteMembers.params).toEqual([['row-m1', newMemberId], 'active']);
    expect(deleteTeams.sql).toBe('DELETE FROM teams WHERE snapshot_key = $2 AND active = 1 AND NOT (id = ANY($1::text[]))');
    expect(deleteTeams.params).toEqual([['row-t1'], 'active']);
    // Nhân viên phải được chuyển tổ trước khi xóa tổ thừa (khóa ngoại ON DELETE CASCADE).
    expect(calls.indexOf(memberUpserts.at(-1))).toBeLessThan(calls.indexOf(deleteMembers));
    expect(calls.indexOf(deleteMembers)).toBeLessThan(calls.indexOf(deleteTeams));
    expect(calls.at(-1).sql).toBe('COMMIT');
  });
});

describe('matchRosterRowIds (v4-save-paths 7.1)', () => {
  const team = (id, members) => ({ id, name: id, members: members.map(([memberId, name]) => ({ id: memberId, name })) });
  const ids = (rows) => rows.map((row) => [row.rowId, row.members.map((member) => member.rowId)]);
  const isNew = (value) => /^[0-9a-f-]{36}$/.test(value);

  it('tổ và nhân viên có mã cũ dùng lại mã dòng; mã mới nhận mã dòng mới', () => {
    const rows = matchRosterRowIds(
      [{ id: 'row-t1', legacy_team_id: 'team-1' }],
      [{ id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1', full_name: 'Phương' }],
      { version: 1, teams: [team('team-1', [['m-1', 'Phương đổi tên'], ['m-2', 'Hạnh']]), team('team-2', [])] },
    );
    expect(rows[0].rowId).toBe('row-t1');
    expect(rows[0].members[0].rowId).toBe('row-m1');
    expect(isNew(rows[0].members[1].rowId)).toBe(true);
    expect(isNew(rows[1].rowId)).toBe(true);
    expect(rows[0]).toMatchObject({ legacyTeamId: 'team-1', sortOrder: 0, members: [{ legacyMemberId: 'm-1', name: 'Phương đổi tên', sortOrder: 0 }, { sortOrder: 1 }] });
  });

  it('nhân viên chuyển tổ giữ mã dòng, team_id theo tổ mới', () => {
    const rows = matchRosterRowIds(
      [{ id: 'row-t1', legacy_team_id: 'team-1' }, { id: 'row-t2', legacy_team_id: 'team-2' }],
      [{ id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1', full_name: 'Phương' }],
      { version: 1, teams: [team('team-1', []), team('team-2', [['m-1', 'Phương']])] },
    );
    expect(ids(rows)).toEqual([['row-t1', []], ['row-t2', ['row-m1']]]);
  });

  it('dòng cũ không có mã nhân viên: ghép theo tổ và tên (không phân biệt dấu, hoa thường, khoảng trắng)', () => {
    const rows = matchRosterRowIds(
      [{ id: 'row-t1', legacy_team_id: 'team-1' }, { id: 'row-t2', legacy_team_id: 'team-2' }],
      [
        { id: 'row-m1', team_id: 'row-t1', legacy_member_id: '', full_name: 'Phương' },
        { id: 'row-m2', team_id: 'row-t2', legacy_member_id: '', full_name: 'Nguyễn  Văn Đạt' },
      ],
      { version: 1, teams: [team('team-1', [['team-1-phuong', 'phuong'], ['team-1-dat', 'nguyen van dat']]), team('team-2', [['team-2-dat', 'NGUYEN VAN DAT']])] },
    );
    expect(rows[0].members[0].rowId).toBe('row-m1');
    expect(isNew(rows[0].members[1].rowId)).toBe(true);
    expect(rows[1].members[0].rowId).toBe('row-m2');
  });

  it('hai nhân viên cùng mã ở hai tổ: mỗi mã dòng dùng một lần, ưu tiên dòng cùng tổ', () => {
    const existingMembers = [
      { id: 'row-a', team_id: 'row-t1', legacy_member_id: 'lan', full_name: 'Lan' },
      { id: 'row-b', team_id: 'row-t2', legacy_member_id: 'lan', full_name: 'Lan' },
    ];
    const existingTeams = [{ id: 'row-t1', legacy_team_id: 'team-1' }, { id: 'row-t2', legacy_team_id: 'team-2' }];
    const rosterTwoLan = { version: 1, teams: [team('team-1', [['lan', 'Lan']]), team('team-2', [['lan', 'Lan']])] };

    expect(ids(matchRosterRowIds(existingTeams, existingMembers, rosterTwoLan))).toEqual([['row-t1', ['row-a']], ['row-t2', ['row-b']]]);
    expect(ids(matchRosterRowIds(existingTeams, [...existingMembers].reverse(), rosterTwoLan))).toEqual([['row-t1', ['row-a']], ['row-t2', ['row-b']]]);

    const threeLan = { version: 1, teams: [team('team-1', [['lan', 'Lan']]), team('team-2', [['lan', 'Lan']]), team('team-3', [['lan', 'Lan']])] };
    const rows = matchRosterRowIds(existingTeams, existingMembers, threeLan);
    const used = rows.flatMap((entry) => entry.members.map((member) => member.rowId));
    expect(new Set(used).size).toBe(3);
    expect(used.slice(0, 2)).toEqual(['row-a', 'row-b']);
    expect(isNew(used[2])).toBe(true);
  });
});

// v4-save-paths 8.7: lưu Tổ đội kéo theo gán MST trong cùng giao dịch (QĐ-05).
describe('PostgresTeamsStore.writeRosterWithSync (v4-save-paths 8.7)', () => {
  const ASSIGNMENT = {
    id: 'a1', tax_code: '0101234567', effective_from: '2026-01-01', effective_to: '',
    import_member_id: 'row-m1', export_member_id: null, person_import_name: 'An', person_export_name: '',
    team_id: 'row-t1', team_name: 'Team A',
  };
  const renamedRoster = { version: 1, teams: [{ id: 'team-a', name: 'Team A', members: [{ id: 'm-1', name: 'An Mới' }, { id: 'm-2', name: 'Binh' }] }] };

  function createSyncPool({ assignments = [ASSIGNMENT], failOn = null } = {}) {
    const log = [];
    const query = async (sql, params) => {
      log.push({ sql: `${sql}`, params });
      if (failOn?.test(sql)) throw new Error('sync boom');
      if (/^SELECT tm\.id/.test(sql)) return { rows: [{ id: 'row-m1', full_name: 'An Mới', team_id: 'row-t1', team_name: 'Team A' }] };
      if (/^SELECT ma\.id/.test(sql)) return { rows: assignments };
      if (/^SELECT id, legacy_team_id FROM teams\b/.test(sql)) return { rows: [{ id: 'row-t1', legacy_team_id: 'team-a' }] };
      if (/^SELECT id, team_id, legacy_member_id, full_name FROM team_members\b/.test(sql)) {
        return { rows: [{ id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1', full_name: 'An' }] };
      }
      return { rows: [], rowCount: 1 };
    };
    return { log, pool: { query, connect: async () => ({ query, release() {} }) } };
  }
  const indexOf = (log, pattern) => log.findIndex((call) => pattern.test(call.sql));

  it('đổi tên nhân viên: dòng gán MST của người đó đổi theo trong cùng giao dịch, ghi tên người thao tác', async () => {
    const { pool, log } = createSyncPool();

    const result = await new PostgresTeamsStore(pool).writeRosterWithSync(renamedRoster, { actor: 'manager' });

    expect(result.roster.teams[0].members.map((member) => member.name)).toEqual(['An Mới', 'Binh']);
    expect(result.mstSync).toEqual({ status: 'synced', updatedRows: 1, historyCount: 1 });
    // Thứ tự khóa: team_roster trước, mst_assignments sau; đồng bộ chạy sau khi đã xóa dòng thừa và trước COMMIT.
    const rosterLock = indexOf(log, /pg_advisory_xact_lock\(hashtext\('team_roster'\)\)/);
    const mstLock = indexOf(log, /pg_advisory_xact_lock\(hashtext\('mst_assignments'\)\)/);
    expect(rosterLock).toBeGreaterThan(indexOf(log, /^BEGIN$/));
    expect(mstLock).toBeGreaterThan(indexOf(log, /^DELETE FROM teams\b/));
    expect(indexOf(log, /^UPDATE mst_assignments\b/)).toBeGreaterThan(mstLock);
    expect(log.at(-1).sql).toBe('COMMIT');
    const update = log.find((call) => /^UPDATE mst_assignments\b/.test(call.sql));
    expect(update.params[3]).toEqual(['An Mới']);
    expect(update.params[7]).toBe('manager');
  });

  it('đồng bộ gán MST lỗi: ROLLBACK, Tổ đội cũng không lưu', async () => {
    const { pool, log } = createSyncPool({ failOn: /FROM mst_assignments ma\b/ });

    await expect(new PostgresTeamsStore(pool).writeRosterWithSync(renamedRoster, { actor: 'manager' })).rejects.toThrow('sync boom');

    expect(log.at(-1).sql).toBe('ROLLBACK');
    expect(log.some((call) => call.sql === 'COMMIT')).toBe(false);
  });

  it('writeRoster (chữ ký cũ) vẫn trả roster và cũng đồng bộ, người thao tác là system', async () => {
    const { pool, log } = createSyncPool();

    const written = await new PostgresTeamsStore(pool).writeRoster(renamedRoster);

    expect(written).toEqual({ version: 1, teams: [{ id: 'team-a', name: 'Team A', members: [{ id: 'm-1', name: 'An Mới' }, { id: 'm-2', name: 'Binh' }] }] });
    expect(log.find((call) => /^UPDATE mst_assignments\b/.test(call.sql)).params[7]).toBe('system');
  });
});

// team-roster-upgrade B3 (design 5.2 khối cuối + 4.5): sau migration 020, đường ghi roster cũ còn phải
// chỉnh team_memberships cho khớp người đang làm, xóa lead lạc tổ và ghi đúng một event roster_replaced;
// khi bảng chưa có (chưa chạy migration) thì bỏ qua toàn bộ phần này.
describe('PostgresTeamsStore.writeRoster sau migration 020 (team-roster-upgrade B3)', () => {
  const MEMBERSHIP_ROSTER = {
    version: 1,
    teams: [{ id: 'team-a', name: 'Team A', members: [{ id: 'm-1', name: 'An' }, { id: 'm-2', name: 'Binh' }] }],
  };

  function createMembershipPool({ ready = true, activeMembers = [], periods = [], leadRows = [] } = {}) {
    const log = [];
    const query = async (sql, params) => {
      log.push({ sql: `${sql}`, params });
      if (/to_regclass\('team_memberships'\)/.test(sql)) {
        return ready === null ? { rows: [] } : { rows: [{ ready }] };
      }
      if (/^SELECT id, team_id, legacy_member_id FROM team_members\b[\s\S]*active = 1/.test(sql)) return { rows: activeMembers };
      if (/^SELECT id, member_id, team_id, lower\(valid_during\)::text AS from_day/.test(sql)) return { rows: periods };
      if (/^SELECT id, lead_member_key FROM teams\b/.test(sql)) return { rows: leadRows };
      if (/^SELECT id, legacy_team_id FROM teams\b/.test(sql)) return { rows: [] };
      if (/^SELECT id, team_id, legacy_member_id, full_name FROM team_members\b/.test(sql)) return { rows: [] };
      if (/^SELECT tm\.id/.test(sql)) return { rows: [] };
      if (/^SELECT ma\.id/.test(sql)) return { rows: [] };
      return { rows: [], rowCount: 1 };
    };
    return { log, pool: { query, connect: async () => ({ query, release() {} }) } };
  }
  const indexOf = (log, pattern) => log.findIndex((call) => pattern.test(call.sql));

  // Giờ hệ thống đóng băng ở 03:00 UTC = 10:00 Việt Nam ngày 2026-12-04 → today là 2026-12-04.
  function freezeAt20261204() {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T03:00:00.000Z'));
  }

  it('người chưa có khoảng nào: chèn khoảng mở vô hạn; ghi đúng một event roster_replaced với số tổ và người', async () => {
    freezeAt20261204();
    try {
      const { pool, log } = createMembershipPool({
        activeMembers: [
          { id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1' },
          { id: 'row-m2', team_id: 'row-t1', legacy_member_id: 'm-2' },
        ],
        periods: [],
      });

      await new PostgresTeamsStore(pool).writeRoster(MEMBERSHIP_ROSTER);

      const inserts = log.filter((call) => /^INSERT INTO team_memberships\b/.test(call.sql));
      expect(inserts.map((call) => call.params)).toEqual([
        ['row-m1', 'row-t1', null],
        ['row-m2', 'row-t1', null],
      ]);
      const events = log.filter((call) => /^INSERT INTO team_events\b/.test(call.sql));
      expect(events).toHaveLength(1);
      expect(events[0].sql).toContain('roster_replaced');
      expect(JSON.parse(events[0].params[0])).toEqual({ teams: 1, members: 2 });
      expect(events[0].params[1]).toBe('system');
      expect(events[0].params[2]).toBe('2026-12-04T03:00:00.000Z');
      // Phần reconcile chạy sau khi xóa dòng thừa và trước khi đồng bộ gán MST.
      expect(indexOf(log, /^INSERT INTO team_memberships\b/)).toBeGreaterThan(indexOf(log, /^DELETE FROM teams\b/));
      expect(indexOf(log, /^INSERT INTO team_events\b/)).toBeLessThan(indexOf(log, /pg_advisory_xact_lock\(hashtext\('mst_assignments'\)\)/));
      expect(log.at(-1).sql).toBe('COMMIT');
    } finally {
      vi.useRealTimers();
    }
  });

  it('khoảng mở ở tổ khác bắt đầu trước hôm nay: đóng ở hôm qua rồi mở khoảng mới từ hôm nay', async () => {
    freezeAt20261204();
    try {
      const { pool, log } = createMembershipPool({
        activeMembers: [{ id: 'row-m1', team_id: 'row-t2', legacy_member_id: 'm-1' }],
        periods: [{ id: '7', member_id: 'row-m1', team_id: 'row-t1', from_day: '2026-01-01', to_day: null }],
      });

      await new PostgresTeamsStore(pool).writeRoster(MEMBERSHIP_ROSTER);

      const closes = log.filter((call) => /^UPDATE team_memberships\b/.test(call.sql));
      // Đóng hết ngày 2026-12-03 = lưu đầu-cuối nửa mở 2026-12-04.
      expect(closes.map((call) => call.params)).toEqual([['7', '2026-12-04']]);
      const inserts = log.filter((call) => /^INSERT INTO team_memberships\b/.test(call.sql));
      expect(inserts.map((call) => call.params)).toEqual([['row-m1', 'row-t2', '2026-12-04']]);
      expect(log.some((call) => /^DELETE FROM team_memberships\b/.test(call.sql))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('khoảng mở ở tổ khác bắt đầu từ hôm nay: xóa khoảng mở đó rồi chèn lại từ hôm nay', async () => {
    freezeAt20261204();
    try {
      const { pool, log } = createMembershipPool({
        activeMembers: [{ id: 'row-m1', team_id: 'row-t2', legacy_member_id: 'm-1' }],
        periods: [{ id: '8', member_id: 'row-m1', team_id: 'row-t1', from_day: '2026-12-04', to_day: null }],
      });

      await new PostgresTeamsStore(pool).writeRoster(MEMBERSHIP_ROSTER);

      const removes = log.filter((call) => /^DELETE FROM team_memberships\b/.test(call.sql));
      expect(removes.map((call) => call.params)).toEqual([['8']]);
      const inserts = log.filter((call) => /^INSERT INTO team_memberships\b/.test(call.sql));
      expect(inserts.map((call) => call.params)).toEqual([['row-m1', 'row-t2', '2026-12-04']]);
      expect(log.some((call) => /^UPDATE team_memberships\b/.test(call.sql))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('khoảng mở đã đúng tổ: không động vào team_memberships nhưng vẫn ghi event', async () => {
    freezeAt20261204();
    try {
      const { pool, log } = createMembershipPool({
        activeMembers: [{ id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1' }],
        periods: [{ id: '9', member_id: 'row-m1', team_id: 'row-t1', from_day: null, to_day: null }],
      });

      await new PostgresTeamsStore(pool).writeRoster(MEMBERSHIP_ROSTER);

      expect(log.some((call) => /^UPDATE team_memberships\b/.test(call.sql))).toBe(false);
      expect(log.some((call) => /^DELETE FROM team_memberships\b/.test(call.sql))).toBe(false);
      expect(log.some((call) => /^INSERT INTO team_memberships\b/.test(call.sql))).toBe(false);
      expect(log.filter((call) => /^INSERT INTO team_events\b/.test(call.sql))).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lead không còn là người đang làm của tổ: xóa lead_member_key của tổ đó', async () => {
    freezeAt20261204();
    try {
      const { pool, log } = createMembershipPool({
        activeMembers: [{ id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1' }],
        periods: [{ id: '9', member_id: 'row-m1', team_id: 'row-t1', from_day: null, to_day: null }],
        leadRows: [
          { id: 'row-t1', lead_member_key: 'm-9' },
          { id: 'row-t2', lead_member_key: 'm-1' },
        ],
      });

      await new PostgresTeamsStore(pool).writeRoster(MEMBERSHIP_ROSTER);

      const clears = log.filter((call) => /^UPDATE teams SET lead_member_key/.test(call.sql));
      // row-t1 mất lead (m-9 không làm ở tổ); row-t2 giữ lead vì m-1 không làm ở tổ đó — cả hai đều lạc → xóa cả hai.
      expect(clears).toHaveLength(1);
      expect(clears[0].params[0]).toEqual(['row-t1', 'row-t2']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lead vẫn là người đang làm của tổ: không xóa lead_member_key', async () => {
    freezeAt20261204();
    try {
      const { pool, log } = createMembershipPool({
        activeMembers: [{ id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1' }],
        periods: [{ id: '9', member_id: 'row-m1', team_id: 'row-t1', from_day: null, to_day: null }],
        leadRows: [{ id: 'row-t1', lead_member_key: 'm-1' }],
      });

      await new PostgresTeamsStore(pool).writeRoster(MEMBERSHIP_ROSTER);

      expect(log.some((call) => /^UPDATE teams SET lead_member_key/.test(call.sql))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('bảng team_memberships chưa sẵn sàng (to_regclass không trả dòng): bỏ qua toàn bộ phần mới, roster vẫn lưu', async () => {
    freezeAt20261204();
    try {
      const { pool, log } = createMembershipPool({
        ready: null,
        activeMembers: [{ id: 'row-m1', team_id: 'row-t1', legacy_member_id: 'm-1' }],
        periods: [{ id: '7', member_id: 'row-m1', team_id: 'row-t9', from_day: null, to_day: null }],
        leadRows: [{ id: 'row-t1', lead_member_key: 'm-9' }],
      });

      await new PostgresTeamsStore(pool).writeRoster(MEMBERSHIP_ROSTER);

      expect(log.some((call) => /^INSERT INTO team_memberships\b/.test(call.sql))).toBe(false);
      expect(log.some((call) => /^UPDATE team_memberships\b/.test(call.sql))).toBe(false);
      expect(log.some((call) => /^DELETE FROM team_memberships\b/.test(call.sql))).toBe(false);
      expect(log.some((call) => /^INSERT INTO team_events\b/.test(call.sql))).toBe(false);
      expect(log.some((call) => /^UPDATE teams SET lead_member_key/.test(call.sql))).toBe(false);
      // Roster vẫn ghi bình thường và giao dịch vẫn commit.
      expect(log.some((call) => /^INSERT INTO teams\b/.test(call.sql))).toBe(true);
      expect(log.at(-1).sql).toBe('COMMIT');
    } finally {
      vi.useRealTimers();
    }
  });
});
