import { describe, expect, it } from 'vitest';

import { PostgresTeamCommandsStore } from '../../server-v4/src/modules/teams/postgresTeamCommandsStore.ts';
import { PostgresTeamsStore } from '../../server-v4/src/modules/teams/postgresTeamsStore.ts';

// team-roster-upgrade B2 (design 5.2): command store qua fake pool — applyCommand chạy trong MỘT
// transaction: khóa roster, so revision, đọc 3 bộ dòng, applyTeamCommand thuần, ghi state mới,
// ghi effects, insert team_events, sync MST, đọc lại document với revision mới.
const NOW = '2026-12-04T03:10:00.000Z';
const TODAY = '2026-12-04';
const LOCK = 'pg_advisory_xact_lock';

const TEAM_ROWS = [
  { id: 'tr1', legacy_team_id: 'team-one', lead_member_key: 'mem-lan', active: 1, name: 'Tổ 1' },
];
const MEMBER_ROWS = [
  { id: 'mr1', legacy_member_id: 'mem-lan', team_id: 'tr1', full_name: 'Lan', notes: '', aliases: [], active: 1, left_on: null },
];
const MEMBERSHIP_ROWS = [{ member_id: 'mr1', team_id: 'tr1', from_day: null, to_day: null }];

function createPool({ revision = 3, teamRows = TEAM_ROWS, memberRows = MEMBER_ROWS, membershipRows = MEMBERSHIP_ROWS, guardCounts = {}, candidateRows = [], updateRowCount = null } = {}) {
  const log = [];
  let currentRevision = revision;
  const query = async (sql, params) => {
    const text = `${sql}`;
    log.push({ sql: text, params });
    if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [] };
    if (text.includes('pg_advisory_xact_lock')) return { rows: [] };
    if (text.includes('FROM team_events') && text.includes('MAX(id)')) return { rows: [{ revision: currentRevision }] };
    if (text.includes('lead_member_key') && text.includes('FROM teams')) return { rows: teamRows.map((row) => ({ ...row })) };
    if (text.includes('aliases') && text.includes('FROM team_members') && !text.includes('UPDATE')) return { rows: memberRows.map((row) => ({ ...row })) };
    if (text.includes('FROM team_memberships') && text.includes('SELECT')) return { rows: membershipRows.map((row) => ({ ...row })) };
    if (text.includes('INSERT INTO team_events')) {
      currentRevision += 1;
      return { rows: [], rowCount: 1 };
    }
    if (text.includes('FROM mst_assignments') && text.includes('COUNT')) return { rows: [{ count: guardCounts.mst ?? 0 }] };
    if (text.includes('FROM declarations') && text.includes('COUNT')) return { rows: [{ count: guardCounts.declarations ?? 0 }] };
    if (text.includes('FROM auth_accounts') && text.includes('COUNT')) return { rows: [{ count: guardCounts.accounts ?? 0 }] };
    if (/^SELECT d\.id::text AS id/.test(text.trim())) return { rows: candidateRows.map((row) => ({ ...row })) };
    if (/^UPDATE declarations d SET/.test(text.trim())) {
      const ids = Array.isArray(params?.[0]) ? params[0] : [];
      const kept = updateRowCount === null ? ids : ids.slice(0, updateRowCount);
      return { rows: kept.map((id) => ({ id })), rowCount: kept.length };
    }
    return { rows: [], rowCount: 1 };
  };
  return { log, query, connect: async () => ({ query, release() {} }) };
}

const idx = (pool, pattern) => pool.log.findIndex(({ sql }) => pattern.test(sql));
const positions = (pool, pattern) => pool.log.map(({ sql }, i) => (pattern.test(sql) ? i : -1)).filter((i) => i >= 0);

describe('postgresTeamCommandsStore applyCommand — createTeam happy path', () => {
  it('thứ tự câu lệnh: khóa, revision, ba câu đọc, upsert, xóa+chèn periods, chèn events, sync MST, đọc lại — tất cả trong một transaction', async () => {
    const pool = createPool();
    const result = await new PostgresTeamCommandsStore(pool).applyCommand({
      command: { type: 'createTeam', name: 'Tổ 2' },
      expectedRevision: 3,
      actor: 'admin',
      today: TODAY,
      now: NOW,
    });

    const begin = idx(pool, /^BEGIN$/);
    const lock = idx(pool, /pg_advisory_xact_lock/);
    const revision = idx(pool, /FROM team_events/);
    const readTeams = idx(pool, /lead_member_key/);
    const readMembers = idx(pool, /aliases/);
    const readMemberships = idx(pool, /FROM team_memberships/);
    const upsertTeam = positions(pool, /INSERT INTO teams/);
    const deletePeriods = idx(pool, /DELETE FROM team_memberships/);
    const insertPeriods = idx(pool, /INSERT INTO team_memberships/);
    const insertEvents = idx(pool, /INSERT INTO team_events/);
    const commit = idx(pool, /^COMMIT$/);
    const rollback = idx(pool, /^ROLLBACK$/);

    expect(begin).toBe(0);
    expect(lock).toBeGreaterThan(begin);
    expect(revision).toBeGreaterThan(lock);
    expect(readTeams).toBeGreaterThan(revision);
    expect(readMembers).toBeGreaterThan(readTeams);
    expect(readMemberships).toBeGreaterThan(readMembers);
    expect(upsertTeam.length).toBeGreaterThanOrEqual(2);
    expect(upsertTeam[0]).toBeGreaterThan(readMemberships);
    expect(deletePeriods).toBeGreaterThan(upsertTeam[0]);
    expect(insertPeriods).toBeGreaterThan(deletePeriods);
    expect(insertEvents).toBeGreaterThan(insertPeriods);
    // sync MST chạy sau khi chèn events, trước khi đọc lại
    const secondRevisionRead = positions(pool, /FROM team_events/)[1];
    expect(secondRevisionRead).toBeGreaterThan(insertEvents);
    expect(commit).toBeGreaterThan(secondRevisionRead);
    expect(rollback).toBe(-1);

    // upsert tổ mới dùng row id mới, tổ cũ giữ row id tr1
    const teamUpserts = pool.log.filter(({ sql }) => /INSERT INTO teams/.test(sql));
    const upsertedRowIds = teamUpserts.map(({ params }) => params[0]);
    expect(upsertedRowIds).toContain('tr1');
    expect(upsertedRowIds.some((id) => id !== 'tr1' && typeof id === 'string' && id.length > 0)).toBe(true);
    // cột lead_member_key của tổ 1 giữ mem-lan
    const teamOneUpsert = teamUpserts.find(({ params }) => params[0] === 'tr1');
    expect(teamOneUpsert.params).toContain('mem-lan');

    expect(result.roster).toMatchObject({ version: 1 });
    expect(typeof result.roster.revision).toBe('number');
    expect(result).toHaveProperty('mstSync');
    expect(result).toHaveProperty('declarations');
  });
});

describe('postgresTeamCommandsStore applyCommand — stale revision', () => {
  it('revision khác expectedRevision: 409 roster_stale, ROLLBACK, không câu ghi nào', async () => {
    const pool = createPool({ revision: 9 });
    await expect(
      new PostgresTeamCommandsStore(pool).applyCommand({
        command: { type: 'createTeam', name: 'Tổ 2' },
        expectedRevision: 3,
        actor: 'admin',
        today: TODAY,
        now: NOW,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'roster_stale',
      message: 'Tổ đội vừa được người khác sửa. Tải lại rồi thực hiện lại.',
    });

    expect(idx(pool, /^ROLLBACK$/)).toBeGreaterThan(-1);
    expect(idx(pool, /^COMMIT$/)).toBe(-1);
    expect(positions(pool, /INSERT INTO teams/)).toEqual([]);
    expect(positions(pool, /INSERT INTO team_events/)).toEqual([]);
    expect(positions(pool, /DELETE FROM team_memberships/)).toEqual([]);
  });
});

// Fixture hai tổ cho các test chuyển tổ / đổi tên / xóa người.
const TWO_TEAM_ROWS = [
  { id: 'tr1', legacy_team_id: 'team-one', lead_member_key: '', active: 1, name: 'Tổ 1' },
  { id: 'tr2', legacy_team_id: 'team-two', lead_member_key: '', active: 1, name: 'Tổ 2' },
];
const TWO_MEMBER_ROWS = [
  { id: 'mr1', legacy_member_id: 'mem-lan', team_id: 'tr1', full_name: 'Lan', notes: '', aliases: [], active: 1, left_on: null },
];
const TWO_MEMBERSHIP_ROWS = [{ member_id: 'mr1', team_id: 'tr1', from_day: null, to_day: null }];

const moveCandidate = (overrides = {}) => ({
  id: 'd-1',
  declaration_no: '10512345678',
  branch_code: '01',
  team: 'Tổ 1',
  reviewed: false,
  ...overrides,
});

const moveCommand = (overrides = {}) => ({
  type: 'moveMember',
  memberId: 'mem-lan',
  toTeamId: 'team-two',
  from: '2026-12-04',
  updateDeclarations: true,
  expectedDeclarations: 0,
  ...overrides,
});

const applyInput = (command) => ({ command, expectedRevision: 3, actor: 'admin', today: TODAY, now: NOW });

const queries = (pool, pattern) => pool.log.filter(({ sql }) => pattern.test(sql));

describe('postgresTeamCommandsStore applyCommand — renameTeam', () => {
  it('ba câu update hiệu ứng chạy trước khi chèn event; team_renamed kèm số dòng tờ khai và điểm cộng trừ', async () => {
    const pool = createPool({ teamRows: TWO_TEAM_ROWS, memberRows: TWO_MEMBER_ROWS, membershipRows: TWO_MEMBERSHIP_ROWS });
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput({ type: 'renameTeam', teamId: 'team-one', name: 'Tổ Một' }));

    const declUpdate = idx(pool, /UPDATE declarations SET team_name_snapshot/);
    const adjUpdate = idx(pool, /UPDATE kpi_adjustments SET team_name_snapshot/);
    const accUpdate = idx(pool, /UPDATE auth_accounts SET team_name/);
    const insertEvent = idx(pool, /INSERT INTO team_events/);
    expect(declUpdate).toBeGreaterThan(-1);
    expect(adjUpdate).toBeGreaterThan(-1);
    expect(accUpdate).toBeGreaterThan(-1);
    expect(declUpdate).toBeLessThan(insertEvent);
    expect(adjUpdate).toBeLessThan(insertEvent);
    expect(accUpdate).toBeLessThan(insertEvent);

    const decl = queries(pool, /UPDATE declarations SET team_name_snapshot/)[0];
    expect(decl.params).toEqual(['Tổ 1', 'Tổ Một']);
    const acc = queries(pool, /UPDATE auth_accounts SET team_name/)[0];
    expect(acc.params).toEqual(['Tổ Một', 'team-one']);
    // Hồi quy D1: chỉ số tham số trong câu SQL phải liên tục từ $1 — postgres từ chối
    // "could not determine data type" khi $1 không xuất hiện trong câu (lỗi thật trên stack test).
    expect(acc.sql).toContain('$1');
    expect(acc.sql).toContain('$2');
    expect(acc.sql).not.toContain('$3');

    const event = queries(pool, /INSERT INTO team_events/)[0];
    expect(event.params[0]).toBe('team_renamed');
    const payload = JSON.parse(event.params[1]);
    expect(payload).toMatchObject({ teamId: 'team-one', from: 'Tổ 1', to: 'Tổ Một', declarations: 1, adjustments: 1 });
    expect(event.params[2]).toBe('admin');
    expect(event.params[3]).toBe(NOW);
  });

  it('M04: còn tổ khác cùng tên cũ thì không đổi lịch sử tờ khai và phiếu', async () => {
    const pool = createPool({
      teamRows: [
        ...TWO_TEAM_ROWS,
        { id: 'tr-old', legacy_team_id: 'team-old', lead_member_key: '', active: 0, name: 'Tổ 1' },
      ],
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
    });
    await expect(
      new PostgresTeamCommandsStore(pool).applyCommand(applyInput({ type: 'renameTeam', teamId: 'team-one', name: 'Tổ Một' })),
    ).rejects.toMatchObject({ code: 'team_rename_ambiguous' });
    expect(positions(pool, /UPDATE declarations SET team_name_snapshot/)).toEqual([]);
    expect(positions(pool, /UPDATE kpi_adjustments SET team_name_snapshot/)).toEqual([]);
    expect(idx(pool, /^ROLLBACK$/)).toBeGreaterThan(-1);
  });
});

describe('postgresTeamCommandsStore applyCommand — moveMember restamp', () => {
  it('expected lệch willChange: 409 preview_stale, ROLLBACK, không câu ghi nào', async () => {
    const pool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
      candidateRows: [moveCandidate()],
    });
    await expect(
      new PostgresTeamCommandsStore(pool).applyCommand(applyInput(moveCommand({ expectedDeclarations: 99 }))),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'preview_stale',
      message: 'Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi thực hiện.',
    });

    expect(idx(pool, /^ROLLBACK$/)).toBeGreaterThan(-1);
    expect(idx(pool, /^COMMIT$/)).toBe(-1);
    expect(positions(pool, /INSERT INTO teams/)).toEqual([]);
    expect(positions(pool, /UPDATE declarations d SET/)).toEqual([]);
    expect(positions(pool, /INSERT INTO team_events/)).toEqual([]);
  });

  it('expected khớp: update đúng id willChange, event team_move đúng payload, member_moved kèm số tờ khai', async () => {
    const candidates = [
      moveCandidate({ id: 'd-1' }),
      moveCandidate({ id: 'd-2', declaration_no: '10599999999' }),
      moveCandidate({ id: 'd-3', reviewed: true }),
      moveCandidate({ id: 'd-4', team: 'Tổ 2' }),
    ];
    const pool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
      candidateRows: candidates,
    });
    const result = await new PostgresTeamCommandsStore(pool).applyCommand(applyInput(moveCommand({ expectedDeclarations: 2 })));

    expect(result.declarations).toBe(2);
    const update = queries(pool, /UPDATE declarations d SET/)[0];
    expect(update.params[0]).toEqual(['d-1', 'd-2']);
    expect(update.params[1]).toBe('Tổ 2');
    expect(update.sql).toContain('d.reviewed = FALSE');
    expect(update.sql).toContain('d.deleted_at IS NULL');

    const declEvents = queries(pool, /INSERT INTO declaration_events/)[0];
    expect(declEvents.params[0]).toEqual(['d-1', 'd-2']);
    const payloads = declEvents.params[1].map((entry) => JSON.parse(entry));
    expect(payloads[0]).toEqual({
      key: '10512345678_01',
      source: 'team_move',
      changes: [{ field: 'team', before: 'Tổ 1', after: 'Tổ 2' }],
    });
    expect(payloads[1].key).toBe('10599999999_01');

    const teamEvent = queries(pool, /INSERT INTO team_events/)[0];
    expect(teamEvent.params[0]).toBe('member_moved');
    expect(JSON.parse(teamEvent.params[1])).toMatchObject({ memberId: 'mem-lan', toTeam: 'Tổ 2', declarations: 2 });

    // d-3 reviewed và d-4 đã đúng tổ không bị đụng vào
    expect(update.params[0]).not.toContain('d-3');
    expect(update.params[0]).not.toContain('d-4');
  });

  it('M05: cùng số tờ nhưng danh sách đổi thì 409 preview_stale, không ghi gì', async () => {
    const previewPool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
      candidateRows: [moveCandidate({ id: 'd-1' }), moveCandidate({ id: 'd-2', declaration_no: '10599999999' })],
    });
    const preview = await new PostgresTeamCommandsStore(previewPool).previewMove({
      memberId: 'mem-lan',
      toTeamId: 'team-two',
      from: '2026-12-04',
    });
    const applyPool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
      candidateRows: [moveCandidate({ id: 'd-1' }), moveCandidate({ id: 'd-9', declaration_no: '10500000009' })],
    });
    await expect(
      new PostgresTeamCommandsStore(applyPool).applyCommand(
        applyInput(moveCommand({ expectedDeclarations: preview.willChange, expectedDeclarationFingerprint: preview.changeFingerprint })),
      ),
    ).rejects.toMatchObject({ code: 'preview_stale' });
    expect(positions(applyPool, /UPDATE declarations d SET/)).toEqual([]);
  });

  it('M05: nhật ký chỉ ghi tờ cơ sở dữ liệu xác nhận đã sửa', async () => {
    const pool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
      candidateRows: [moveCandidate({ id: 'd-1' }), moveCandidate({ id: 'd-2', declaration_no: '10599999999' })],
      updateRowCount: 1,
    });
    const result = await new PostgresTeamCommandsStore(pool).applyCommand(applyInput(moveCommand({ expectedDeclarations: 2 })));
    expect(result.declarations).toBe(1);
    const declEvents = queries(pool, /INSERT INTO declaration_events/)[0];
    expect(declEvents.params[0]).toEqual(['d-1']);
  });
});

describe('postgresTeamCommandsStore applyCommand — removeMember guard', () => {
  it('còn tham chiếu MST: 409 member_in_use, ROLLBACK, không xóa dòng nhân viên', async () => {
    const pool = createPool({ guardCounts: { mst: 2 } });
    await expect(
      new PostgresTeamCommandsStore(pool).applyCommand(applyInput({ type: 'removeMember', memberId: 'mem-lan' })),
    ).rejects.toMatchObject({ statusCode: 409, code: 'member_in_use' });

    expect(idx(pool, /^ROLLBACK$/)).toBeGreaterThan(-1);
    expect(positions(pool, /DELETE FROM team_members WHERE id/)).toEqual([]);
    expect(positions(pool, /INSERT INTO team_events/)).toEqual([]);
  });

  it('tờ khai hoặc tài khoản còn tham chiếu cũng member_in_use', async () => {
    const byDeclarations = createPool({ guardCounts: { declarations: 1 } });
    await expect(
      new PostgresTeamCommandsStore(byDeclarations).applyCommand(applyInput({ type: 'removeMember', memberId: 'mem-lan' })),
    ).rejects.toMatchObject({ code: 'member_in_use' });

    const byAccounts = createPool({ guardCounts: { accounts: 1 } });
    await expect(
      new PostgresTeamCommandsStore(byAccounts).applyCommand(applyInput({ type: 'removeMember', memberId: 'mem-lan' })),
    ).rejects.toMatchObject({ code: 'member_in_use' });
  });

  it('mọi đếm bằng 0: xóa đúng dòng nhân viên và ghi event member_removed', async () => {
    const pool = createPool();
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput({ type: 'removeMember', memberId: 'mem-lan' }));

    const deletion = queries(pool, /DELETE FROM team_members WHERE id/)[0];
    expect(deletion).toBeDefined();
    expect(deletion.params).toEqual(['mr1']);
    const event = queries(pool, /INSERT INTO team_events/)[0];
    expect(event.params[0]).toBe('member_removed');
    expect(idx(pool, /^COMMIT$/)).toBeGreaterThan(-1);
  });
});

describe('postgresTeamCommandsStore applyCommand — M06 tên lịch sử', () => {
  it('đổi tên nhân viên không ghi đè tên trên tờ khai đã lưu', async () => {
    const pool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
    });
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput({ type: 'updateMember', memberId: 'mem-lan', name: 'Lan Anh' }));
    expect(positions(pool, /UPDATE declarations SET staff_name_snapshot/)).toEqual([]);
    expect(positions(pool, /UPDATE declarations d SET staff_name_snapshot/)).toEqual([]);
    const acc = queries(pool, /UPDATE auth_accounts SET member_name/)[0];
    expect(acc.params).toEqual(['mem-lan', 'Lan Anh']);
  });
});

describe('postgresTeamCommandsStore applyCommand — lỗi plan thuần', () => {
  it('team_name_taken: lỗi nguyên vẹn, ROLLBACK, không câu ghi nào', async () => {
    const pool = createPool();
    await expect(
      new PostgresTeamCommandsStore(pool).applyCommand(applyInput({ type: 'createTeam', name: 'Tổ 1' })),
    ).rejects.toMatchObject({ code: 'team_name_taken' });

    expect(idx(pool, /^ROLLBACK$/)).toBeGreaterThan(-1);
    expect(positions(pool, /INSERT INTO teams/)).toEqual([]);
    expect(positions(pool, /INSERT INTO team_events/)).toEqual([]);
    expect(positions(pool, /DELETE FROM team_memberships/)).toEqual([]);
  });
});

describe('postgresTeamCommandsStore previewMove', () => {
  it('đếm willChange/skippedReviewed từ ứng viên, không transaction không ghi', async () => {
    const candidates = [
      moveCandidate({ id: 'd-1' }),
      moveCandidate({ id: 'd-2' }),
      moveCandidate({ id: 'd-3', reviewed: true }),
      moveCandidate({ id: 'd-4', team: 'Tổ 2' }),
    ];
    const pool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
      candidateRows: candidates,
    });
    const result = await new PostgresTeamCommandsStore(pool).previewMove({ memberId: 'mem-lan', toTeamId: 'team-two', from: '2020-01-01' });

    expect(result).toMatchObject({ willChange: 2, skippedReviewed: 1 });
    expect(typeof result.changeFingerprint).toBe('string');
    expect(result.changeFingerprint.length).toBeGreaterThan(0);
    expect(positions(pool, /^BEGIN$/)).toEqual([]);
    expect(positions(pool, /INSERT INTO teams/)).toEqual([]);
    expect(positions(pool, /UPDATE declarations/)).toEqual([]);
    // câu ứng viên lọc từ ngày chuyển và theo tên chữ thường
    const candidateQuery = queries(pool, /^SELECT d\.id::text AS id/)[0];
    expect(candidateQuery.params[0]).toBe('2020-01-01');
    expect(candidateQuery.params[1]).toEqual(['lan']);
  });

  it('lỗi plan (same_team) trả nguyên vẹn', async () => {
    const memberRows = [
      { id: 'mr1', legacy_member_id: 'mem-lan', team_id: 'tr2', full_name: 'Lan', notes: '', aliases: [], active: 1, left_on: null },
    ];
    const membershipRows = [{ member_id: 'mr1', team_id: 'tr2', from_day: null, to_day: null }];
    const pool = createPool({ teamRows: TWO_TEAM_ROWS, memberRows, membershipRows });
    await expect(
      new PostgresTeamCommandsStore(pool).previewMove({ memberId: 'mem-lan', toTeamId: 'team-two', from: '2020-01-01' }),
    ).rejects.toMatchObject({ code: 'same_team' });
  });
});

describe('postgresTeamCommandsStore readHistory', () => {
  const historyRows = [
    { id: 9, event_type: 'member_moved', payload: { memberId: 'mem-lan' }, actor_username: 'admin', occurred_at: new Date('2026-12-04T03:00:00Z') },
    { id: 7, event_type: 'team_created', payload: { name: 'Tổ 2' }, actor_username: 'admin', occurred_at: new Date('2026-12-03T03:00:00Z') },
  ];

  function historyPool(rows) {
    const log = [];
    const query = async (sql, params) => {
      log.push({ sql: `${sql}`, params });
      return { rows: rows.map((row) => ({ ...row })) };
    };
    return { log, query };
  }

  it('trang đầy: nextBefore là id nhỏ nhất của trang; before có mặt thì lọc id < before', async () => {
    const pool = historyPool(historyRows);
    const result = await new PostgresTeamCommandsStore(pool).readHistory({ limit: 2, before: 10 });

    expect(result.events).toHaveLength(2);
    expect(result.events[0]).toMatchObject({ id: 9, type: 'member_moved', actor: 'admin' });
    expect(result.events[0].payload).toEqual({ memberId: 'mem-lan' });
    expect(result.events[0].at).toBe('2026-12-04T03:00:00.000Z');
    expect(result.nextBefore).toBe(7);
    expect(pool.log[0].sql).toContain('id < $2');
    expect(pool.log[0].sql).toContain('ORDER BY id DESC');
    expect(pool.log[0].params).toEqual([2, 10]);
  });

  it('trang không đầy: nextBefore null', async () => {
    const pool = historyPool([historyRows[0]]);
    const result = await new PostgresTeamCommandsStore(pool).readHistory({ limit: 50, before: null });
    expect(result.nextBefore).toBeNull();
    expect(pool.log[0].params).toEqual([50, null]);
  });
});

describe('postgresTeamCommandsStore readOverviewFacts', () => {
  it('đọc MST đang chạy và đếm tờ khai theo tên, map sang camelCase', async () => {
    const log = [];
    const query = async (sql, params) => {
      const text = `${sql}`;
      log.push({ sql: text, params });
      if (text.includes('FROM mst_assignments')) {
        return { rows: [{ tax_code: '0999000011', person_import_name: 'Lan', person_export_name: '' }] };
      }
      if (text.includes('GROUP BY staff_name_snapshot')) {
        return { rows: [{ name: 'Lan', declarations: 5, last_date: '2026-11-30' }] };
      }
      return { rows: [] };
    };
    const result = await new PostgresTeamCommandsStore({ query }).readOverviewFacts('2026-12-04');

    expect(result.runningMst).toEqual([{ taxCode: '0999000011', personImport: 'Lan', personExport: '' }]);
    expect(result.staffCounts).toEqual([{ name: 'Lan', declarations: 5, lastDate: '2026-11-30' }]);
    expect(log[0].sql).toContain('valid_during @> $1::date');
    expect(log[1].sql).toContain('declared_at >= ($1::date - 365)');
    expect(log[0].params).toEqual(['2026-12-04']);
    expect(log[1].params).toEqual(['2026-12-04']);
  });
});

// --- A2 (spec team-roster-manager-dates, design 2.6): lệnh sửa ngày qua store ---
// Fixture Hương: giai đoạn Tổ 1 tới 2026-11-30, giai đoạn Tổ 2 từ 2026-12-01 (khuyến mãi 01/12).
const HUONG_MEMBER_ROWS = [
  { id: 'mrh', legacy_member_id: 'mem-huong', team_id: 'tr2', full_name: 'Hương', notes: '', aliases: [], active: 1, left_on: null },
];
const HUONG_MEMBERSHIP_ROWS = [
  { member_id: 'mrh', team_id: 'tr1', from_day: null, to_day: '2026-11-30' },
  { member_id: 'mrh', team_id: 'tr2', from_day: '2026-12-01', to_day: null },
];
const huongPool = (overrides = {}) =>
  createPool({ teamRows: TWO_TEAM_ROWS, memberRows: HUONG_MEMBER_ROWS, membershipRows: HUONG_MEMBERSHIP_ROWS, ...overrides });
const fixStartCommand = (overrides = {}) => ({
  type: 'changePeriodStart',
  memberId: 'mem-huong',
  from: '2026-12-01',
  newFrom: '2026-11-20',
  updateDeclarations: true,
  expectedDeclarations: 0,
  ...overrides,
});

describe('postgresTeamCommandsStore applyCommand — changePeriodStart restamp', () => {
  it('hiệu ứng có toDate: câu đọc ứng viên có biên trên, params [fromDate, names, toDate]', async () => {
    const pool = huongPool({ candidateRows: [moveCandidate({ team: 'Tổ 1' })] });
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput(fixStartCommand({ expectedDeclarations: 1 })));

    const candidateQuery = queries(pool, /^SELECT d\.id::text AS id/)[0];
    expect(candidateQuery.sql).toContain('d.declared_at <= $3::date');
    expect(candidateQuery.sql).toContain('d.declared_at >= $1::date');
    expect(candidateQuery.params).toEqual(['2026-11-20', ['hương'], '2026-11-30']);
  });

  it('hiệu ứng không có toDate (moveMember): câu đọc ứng viên KHÔNG có biên trên, params hai phần tử', async () => {
    const pool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
      candidateRows: [],
    });
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput(moveCommand({ expectedDeclarations: 0 })));

    const candidateQuery = queries(pool, /^SELECT d\.id::text AS id/)[0];
    expect(candidateQuery.sql).not.toContain('d.declared_at <=');
    expect(candidateQuery.params).toHaveLength(2);
  });

  it('expected lệch willChange: 409 preview_stale, ROLLBACK, không câu ghi nào', async () => {
    const pool = huongPool({ candidateRows: [moveCandidate({ team: 'Tổ 1' })] });
    await expect(
      new PostgresTeamCommandsStore(pool).applyCommand(applyInput(fixStartCommand({ expectedDeclarations: 99 }))),
    ).rejects.toMatchObject({ statusCode: 409, code: 'preview_stale' });

    expect(idx(pool, /^ROLLBACK$/)).toBeGreaterThan(-1);
    expect(idx(pool, /^COMMIT$/)).toBe(-1);
    expect(positions(pool, /UPDATE declarations d SET/)).toEqual([]);
    expect(positions(pool, /INSERT INTO team_events/)).toEqual([]);
  });

  it('expected khớp: event period_date_changed kèm declarations và kind; declaration_events source team_date_fix', async () => {
    const pool = huongPool({ candidateRows: [moveCandidate({ id: 'd-1', team: 'Tổ 1' })] });
    const result = await new PostgresTeamCommandsStore(pool).applyCommand(applyInput(fixStartCommand({ expectedDeclarations: 1 })));

    expect(result.declarations).toBe(1);
    const teamEvent = queries(pool, /INSERT INTO team_events/)[0];
    expect(teamEvent.params[0]).toBe('period_date_changed');
    expect(JSON.parse(teamEvent.params[1])).toMatchObject({
      memberId: 'mem-huong',
      kind: 'move',
      team: 'Tổ 2',
      fromTeam: 'Tổ 1',
      oldDate: '2026-12-01',
      newDate: '2026-11-20',
      declarations: 1,
    });

    const declEvents = queries(pool, /INSERT INTO declaration_events/)[0];
    expect(declEvents.sql).toContain("'team_move'");
    const payloads = declEvents.params[1].map((entry) => JSON.parse(entry));
    expect(payloads[0].source).toBe('team_date_fix');
    expect(payloads[0].changes).toEqual([{ field: 'team', before: 'Tổ 1', after: 'Tổ 2' }]);
  });

  it('không restamp (updateDeclarations false): payload period_date_changed vẫn có declarations bằng 0', async () => {
    const pool = huongPool();
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput(fixStartCommand({ updateDeclarations: false })));

    const teamEvent = queries(pool, /INSERT INTO team_events/)[0];
    expect(teamEvent.params[0]).toBe('period_date_changed');
    expect(JSON.parse(teamEvent.params[1]).declarations).toBe(0);
    expect(positions(pool, /UPDATE declarations d SET/)).toEqual([]);
  });

  it('moveMember vẫn ghi source team_move (không đổi hành vi cũ)', async () => {
    const pool = createPool({
      teamRows: TWO_TEAM_ROWS,
      memberRows: TWO_MEMBER_ROWS,
      membershipRows: TWO_MEMBERSHIP_ROWS,
      candidateRows: [moveCandidate({ id: 'd-1' })],
    });
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput(moveCommand({ expectedDeclarations: 1 })));

    const declEvents = queries(pool, /INSERT INTO declaration_events/)[0];
    const payloads = declEvents.params[1].map((entry) => JSON.parse(entry));
    expect(payloads[0].source).toBe('team_move');
  });
});

describe('postgresTeamCommandsStore previewDateChange', () => {
  it('trả đủ năm trường từ ứng viên; không transaction, không ghi', async () => {
    const pool = huongPool({
      candidateRows: [moveCandidate({ id: 'd-1', team: 'Tổ 1' }), moveCandidate({ id: 'd-2', team: 'Tổ 1', reviewed: true })],
    });
    const result = await new PostgresTeamCommandsStore(pool).previewDateChange({ memberId: 'mem-huong', from: '2026-12-01', newFrom: '2026-11-20' });

    expect(result).toMatchObject({ willChange: 1, skippedReviewed: 1, fromDate: '2026-11-20', toDate: '2026-11-30', toTeam: 'Tổ 2' });
    expect(typeof result.changeFingerprint).toBe('string');
    expect(positions(pool, /^BEGIN$/)).toEqual([]);
    expect(positions(pool, /UPDATE declarations/)).toEqual([]);
    expect(positions(pool, /INSERT INTO/)).toEqual([]);
    const candidateQuery = queries(pool, /^SELECT d\.id::text AS id/)[0];
    expect(candidateQuery.params).toEqual(['2026-11-20', ['hương'], '2026-11-30']);
  });

  it('không hiệu ứng (kind start): năm trường về 0/rỗng, không đọc ứng viên', async () => {
    const memberRows = [
      { id: 'mr1', legacy_member_id: 'mem-lan', team_id: 'tr1', full_name: 'Lan', notes: '', aliases: [], active: 1, left_on: null },
    ];
    const membershipRows = [{ member_id: 'mr1', team_id: 'tr1', from_day: '2026-01-15', to_day: null }];
    const pool = createPool({ teamRows: TWO_TEAM_ROWS, memberRows, membershipRows });
    const result = await new PostgresTeamCommandsStore(pool).previewDateChange({ memberId: 'mem-lan', from: '2026-01-15', newFrom: '2026-01-10' });

    expect(result).toEqual({ willChange: 0, skippedReviewed: 0, fromDate: '', toDate: '', toTeam: '', changeFingerprint: '' });
    expect(positions(pool, /^SELECT d\.id::text AS id/)).toEqual([]);
  });

  it('lỗi plan (period_not_found) trả nguyên vẹn', async () => {
    const pool = huongPool();
    await expect(
      new PostgresTeamCommandsStore(pool).previewDateChange({ memberId: 'mem-huong', from: '2026-12-05', newFrom: '2026-11-20' }),
    ).rejects.toMatchObject({ code: 'period_not_found' });
  });
});

// Regression A2 (spec team-roster-manager-dates): production nối service vào PostgresTeamsStore (facade),
// không phải PostgresTeamCommandsStore — facade phải uỷ quyền previewDateChange nếu không service trả 501.
describe('PostgresTeamsStore facade — uỷ quyền previewDateChange', () => {
  it('facade trả đúng năm trường như command store bên trong', async () => {
    const pool = huongPool({
      candidateRows: [moveCandidate({ id: 'd-1', team: 'Tổ 1' }), moveCandidate({ id: 'd-2', team: 'Tổ 1', reviewed: true })],
    });
    const result = await new PostgresTeamsStore(pool).previewDateChange({ memberId: 'mem-huong', from: '2026-12-01', newFrom: '2026-11-20' });

    expect(result).toMatchObject({ willChange: 1, skippedReviewed: 1, fromDate: '2026-11-20', toDate: '2026-11-30', toTeam: 'Tổ 2' });
    expect(typeof result.changeFingerprint).toBe('string');
  });
});

describe('postgresTeamCommandsStore applyCommand — kind nhóm quản lý (manager-dates 3.2)', () => {
  it('createTeam kind management: câu upsert teams ghi tham số kind là management', async () => {
    const pool = huongPool();
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput({
      type: 'createTeam',
      name: 'Ban quản lý',
      kind: 'management',
    }));
    const upserts = queries(pool, /^INSERT INTO teams /);
    expect(upserts.length).toBeGreaterThan(0);
    const mgmtUpsert = upserts.find((q) => q.params.includes('Ban quản lý'));
    expect(mgmtUpsert).toBeTruthy();
    expect(mgmtUpsert.params).toContain('management');
    const kindIndex = mgmtUpsert.sql.indexOf('kind');
    expect(kindIndex).toBeGreaterThan(-1);
  });

  it('createTeam thường: câu upsert teams ghi tham số kind là team', async () => {
    const pool = huongPool();
    await new PostgresTeamCommandsStore(pool).applyCommand(applyInput({ type: 'createTeam', name: 'Tổ mới' }));
    const upserts = queries(pool, /^INSERT INTO teams /);
    const upsert = upserts.find((q) => q.params.includes('Tổ mới'));
    expect(upsert).toBeTruthy();
    expect(upsert.params).toContain('team');
  });
});
