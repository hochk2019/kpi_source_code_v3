import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { PostgresTeamsStore } from '../../server-v4/src/modules/teams/postgresTeamsStore.ts';
import { normalizeTeamRoster } from '../../server-v4/src/modules/teams/teamRosterDocument.ts';

// Property 5 (spec v4-save-paths-data-loss-fix, task 7.2): lưu Tổ đội giữ mã dòng của tổ và nhân viên còn trong
// roster, để liên kết gán MST không bị đứt. Pool giả giữ hai bảng trong bộ nhớ và hiểu các câu của writeRoster.
function createMemoryPool() {
  const db = { teams: new Map(), members: new Map() };
  const deleted = [];
  let snapshot = null;
  const clone = () => ({ teams: new Map([...db.teams].map(([id, row]) => [id, { ...row }])), members: new Map([...db.members].map(([id, row]) => [id, { ...row }])) });

  const query = async (sql, params = []) => {
    if (/^CREATE /.test(sql) || sql.startsWith('SELECT pg_advisory_xact_lock')) return { rows: [] };
    if (sql === 'BEGIN') { snapshot = clone(); return { rows: [] }; }
    if (sql === 'COMMIT') { snapshot = null; return { rows: [] }; }
    if (sql === 'ROLLBACK') { Object.assign(db, snapshot ?? db); snapshot = null; return { rows: [] }; }
    if (/^SELECT id, legacy_team_id FROM teams/.test(sql)) return { rows: [...db.teams.values()].map((row) => ({ ...row })) };
    if (/^SELECT id, team_id, legacy_member_id, full_name FROM team_members/.test(sql)) return { rows: [...db.members.values()].map((row) => ({ ...row })) };
    if (/^INSERT INTO teams .*ON CONFLICT \(id\) DO UPDATE/.test(sql)) {
      const [id, , legacyTeamId, name, sortOrder] = params;
      db.teams.set(id, { id, legacy_team_id: legacyTeamId, name, sort_order: sortOrder });
      return { rows: [] };
    }
    if (/^INSERT INTO team_members .*ON CONFLICT \(id\) DO UPDATE/.test(sql)) {
      const [id, teamId, , legacyMemberId, fullName, notes, sortOrder] = params;
      if (!db.teams.has(teamId)) throw new Error('vi phạm khóa ngoại team_members.team_id');
      db.members.set(id, { id, team_id: teamId, legacy_member_id: legacyMemberId, full_name: fullName, notes, sort_order: sortOrder });
      return { rows: [] };
    }
    if (/^DELETE FROM team_members .*NOT \(id = ANY\(\$1::text\[\]\)\)/.test(sql)) {
      for (const id of [...db.members.keys()]) if (!params[0].includes(id)) { db.members.delete(id); deleted.push(id); }
      return { rows: [] };
    }
    if (/^DELETE FROM teams .*NOT \(id = ANY\(\$1::text\[\]\)\)/.test(sql)) {
      for (const id of [...db.teams.keys()]) {
        if (params[0].includes(id)) continue;
        db.teams.delete(id);
        deleted.push(id);
        // ON DELETE CASCADE: nhân viên còn trỏ vào tổ bị xóa cũng mất.
        for (const [memberId, row] of [...db.members]) if (row.team_id === id) { db.members.delete(memberId); deleted.push(memberId); }
      }
      return { rows: [] };
    }
    // v4-save-paths 8.7: bước đồng bộ gán MST sau khi lưu Tổ đội; bảng gán MST của pool giả luôn rỗng.
    if (/^SELECT tm\.id, tm\.full_name/.test(sql) || /^SELECT ma\.id, ma\.tax_code/.test(sql)) return { rows: [] };
    throw new Error(`pool giả không hiểu câu: ${sql.slice(0, 70)}`);
  };
  return { db, deleted, query, connect: async () => ({ query, release() {} }) };
}

/** Ảnh chụp: mã tổ → mã dòng; (mã tổ, mã nhân viên) → mã dòng; và roster đọc lại từ hai bảng. */
function snapshotOf(db) {
  const teamKeyByRow = new Map([...db.teams.values()].map((row) => [row.id, row.legacy_team_id]));
  const teams = Object.fromEntries([...db.teams.values()].map((row) => [row.legacy_team_id, row.id]));
  const members = Object.fromEntries([...db.members.values()].map((row) => [`${teamKeyByRow.get(row.team_id)}/${row.legacy_member_id}`, row.id]));
  const memberIdsByLegacy = {};
  for (const row of db.members.values()) (memberIdsByLegacy[row.legacy_member_id] ??= []).push(row.id);
  const roster = [...db.teams.values()].sort((a, b) => a.sort_order - b.sort_order).map((team) => ({
    id: team.legacy_team_id,
    name: team.name,
    members: [...db.members.values()].filter((row) => row.team_id === team.id).sort((a, b) => a.sort_order - b.sort_order).map((row) => ({ id: row.legacy_member_id, name: row.full_name })),
  }));
  return { teams, members, memberIdsByLegacy, roster };
}
const plain = (roster) => roster.teams.map((team) => ({ id: team.id, name: team.name, members: team.members.map((member) => ({ id: member.id, name: member.name })) }));

const NAMES = ['Phương', 'Hạnh', 'Nguyễn Văn Đạt', 'Lan', 'Bình', 'Thảo', 'Đức', 'Mỹ Linh'];
const memberArb = fc.record({ id: fc.constantFrom('lan', 'binh', 'phuong', 'hanh', 'dat', 'thao', ''), name: fc.constantFrom(...NAMES) });
const teamArb = fc.record({ id: fc.constantFrom('team-1', 'team-2', 'team-3', 'team-4', 'team-5'), name: fc.constantFrom('Team 1', 'Tổ Nhập', 'Tổ Xuất', 'Tổ Hỗ trợ'), members: fc.array(memberArb, { maxLength: 6 }) });
const rosterArb = fc.array(teamArb, { minLength: 1, maxLength: 4 }).map((teams) => ({ version: 1, teams }));

describe('Property 5: lưu Tổ đội giữ mã dòng', () => {
  it('tổ và nhân viên có mã cũ còn trong roster mới giữ nguyên mã dòng; dữ liệu đọc lại đúng roster mới', async () => {
    await fc.assert(
      fc.asyncProperty(rosterArb, rosterArb, async (first, second) => {
        const pool = createMemoryPool();
        const store = new PostgresTeamsStore(pool);
        await store.writeRoster(first);
        const before = snapshotOf(pool.db);

        const written = await store.writeRoster(second);
        const after = snapshotOf(pool.db);

        expect(after.roster).toEqual(plain(normalizeTeamRoster(second)));
        expect(plain(written)).toEqual(after.roster);
        // Tổ còn trong roster mới: giữ mã dòng.
        for (const [teamKey, rowId] of Object.entries(before.teams)) {
          if (teamKey in after.teams) expect(after.teams[teamKey]).toBe(rowId);
        }
        // Nhân viên ở lại đúng tổ cũ: giữ mã dòng.
        for (const [memberKey, rowId] of Object.entries(before.members)) {
          if (memberKey in after.members) expect(after.members[memberKey]).toBe(rowId);
        }
        // Nhân viên chuyển tổ: mã dòng cũ của mã nhân viên đó được dùng lại hết mức có thể (không tạo mã mới khi còn mã cũ).
        for (const [legacyId, oldIds] of Object.entries(before.memberIdsByLegacy)) {
          const newIds = after.memberIdsByLegacy[legacyId] ?? [];
          const reused = newIds.filter((id) => oldIds.includes(id)).length;
          expect(reused).toBe(Math.min(oldIds.length, newIds.length));
        }
      }),
      { numRuns: 100 },
    );
  });

  it('lưu lại cùng một roster: không mã dòng nào đổi, không dòng nào bị xóa', async () => {
    await fc.assert(
      fc.asyncProperty(rosterArb, async (roster) => {
        const pool = createMemoryPool();
        const store = new PostgresTeamsStore(pool);
        await store.writeRoster(roster);
        const before = snapshotOf(pool.db);
        pool.deleted.length = 0;

        await store.writeRoster(roster);

        expect(snapshotOf(pool.db)).toEqual(before);
        expect(pool.deleted).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });
});
describe('writeRoster giữ kind đã lưu (manager-dates R4.3)', () => {
  // Pool mô phỏng đúng ngữ nghĩa UPSERT của PostgreSQL: ON CONFLICT DO UPDATE chỉ cập nhật các cột
  // được liệt kê. writeRoster không liệt kê kind nên giá trị kind đã lưu trong bảng phải còn nguyên.
  it('ghi toàn roster không đụng cột kind của dòng teams đã có', async () => {
    const db = { teams: new Map(), members: new Map() };
    db.teams.set('row-mgmt', {
      id: 'row-mgmt', legacy_team_id: 'team-ban-quan-ly', name: 'Ban quản lý',
      sort_order: 0, active: 1, kind: 'management',
    });
    const teamInsertSql = [];
    const query = async (sql, params = []) => {
      if (/^CREATE /.test(sql) || sql.startsWith('SELECT pg_advisory_xact_lock') || sql === 'BEGIN' || sql === 'COMMIT') return { rows: [] };
      if (/^SELECT id, legacy_team_id FROM teams/.test(sql)) return { rows: [...db.teams.values()].map((row) => ({ id: row.id, legacy_team_id: row.legacy_team_id })) };
      if (/^SELECT id, team_id, legacy_member_id, full_name FROM team_members/.test(sql)) return { rows: [] };
      if (/^INSERT INTO teams /.test(sql)) {
        teamInsertSql.push(sql);
        const [id, snapshotKey, legacyTeamId, name, sortOrder, active, updatedAt] = params;
        const prev = db.teams.get(id) ?? {};
        db.teams.set(id, { ...prev, id, snapshot_key: snapshotKey, legacy_team_id: legacyTeamId, name, sort_order: sortOrder, active, updated_at: updatedAt });
        return { rows: [] };
      }
      if (/^INSERT INTO team_members /.test(sql) || /^DELETE FROM /.test(sql)) return { rows: [] };
      if (/^SELECT tm\.id, tm\.full_name/.test(sql) || /^SELECT ma\.id, ma\.tax_code/.test(sql)) return { rows: [] };
      throw new Error(`pool không hiểu câu: ${sql.slice(0, 70)}`);
    };
    const pool = { query, connect: async () => ({ query, release() {} }) };
    const store = new PostgresTeamsStore(pool);
    await store.writeRoster(normalizeTeamRoster({
      version: 1,
      teams: [{ id: 'team-ban-quan-ly', name: 'Ban quản lý', kind: 'management', members: [{ id: 'son', name: 'Sơn' }] }],
    }));

    expect(teamInsertSql.length).toBeGreaterThan(0);
    for (const sql of teamInsertSql) expect(sql).not.toContain('kind');
    expect(db.teams.get('row-mgmt').kind).toBe('management');
  });
});
