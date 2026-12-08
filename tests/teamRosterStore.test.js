import { describe, expect, it, vi } from 'vitest';

import { createTeamRosterStore } from '@/lib/teamRoster.js';

function createTeamRosterHarness(initialValue = null) {
  const storage = new Map();
  const listeners = new Map();
  const auditEntries = [];

  if (initialValue !== null) {
    storage.set('team_test_key', initialValue);
  }

  const getItem = (key) => (storage.has(key) ? storage.get(key) : null);
  // đổi có chủ đích: v4-save-paths 8.21 (lưu Tổ đội gửi máy chủ trước, máy chủ xác nhận rồi mới ghi cache)
  const remote = { fail: null, mstSync: { status: 'synced', updatedRows: 2, historyCount: 1 } };
  const writeRemote = vi.fn(async (_key, value) => {
    if (remote.fail) throw new Error(remote.fail);
    return { value: JSON.parse(value), meta: { mstSync: remote.mstSync } };
  });
  const updateCachedItem = (key, value) => {
    storage.set(key, value);
    const keyListeners = listeners.get(key);
    if (!keyListeners) return Promise.resolve();
    for (const listener of keyListeners) {
      listener();
    }
    return Promise.resolve();
  };
  const subscribe = (key, listener) => {
    const keyListeners = listeners.get(key) ?? new Set();
    keyListeners.add(listener);
    listeners.set(key, keyListeners);
    return () => {
      keyListeners.delete(listener);
      if (!keyListeners.size) {
        listeners.delete(key);
      }
    };
  };
  const safeParse = (json, fallback) => {
    try {
      const value = JSON.parse(json);
      return value ?? fallback;
    } catch {
      return fallback;
    }
  };
  const normalizeStr = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
  const stripDiacritics = (value) =>
    normalizeStr(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  const normalizeName = (value) => stripDiacritics(value).toLowerCase();
  const sanitizeMSTRow = (row) => {
    const record = row && typeof row === 'object' ? row : null;
    const mst = normalizeStr(record?.mst);
    if (!mst) return null;
    return {
      mst,
      company: normalizeStr(record?.company),
      person_import: normalizeStr(record?.person_import),
      person_export: normalizeStr(record?.person_export),
      team: normalizeStr(record?.team),
      effective_from: normalizeStr(record?.effective_from),
      effective_to: normalizeStr(record?.effective_to),
      status: normalizeStr(record?.status),
    };
  };

  const store = createTeamRosterStore({
    getItem,
    writeRemote,
    updateCachedItem,
    subscribe,
    pushAuditLog: (entry) => auditEntries.push(entry),
    safeParse,
    normalizeStr,
    stripDiacritics,
    normalizeName,
    sanitizeMSTRow,
    teamKey: 'team_test_key',
  });

  return { storage, auditEntries, normalizeName, store, writeRemote, remote };
}

describe('teamRosterStore', () => {
  // đổi có chủ đích: v4-save-paths 7.1. Đọc Tổ đội khi cache chưa có dữ liệu chỉ trả roster mặc định, KHÔNG ghi:
  // trước đây đường đọc tự gửi roster mặc định lên máy chủ, ghi đè roster thật và làm đứt liên kết gán MST.
  it('returns the default roster without writing when storage is empty', () => {
    const { storage, store } = createTeamRosterHarness();

    const roster = store.getTeamRoster();

    expect(roster.teams).toHaveLength(3);
    expect(roster.teams[0]).toMatchObject({ name: 'Team 1' });
    expect(storage.has('team_test_key')).toBe(false);
  });

  it('normalizes team and member ids when saving the roster', async () => {
    const { auditEntries, normalizeName, store } = createTeamRosterHarness();

    const saved = await store.setTeamRoster({
      teams: [
        {
          id: 'custom-team',
          name: '  Team X  ',
          members: [
            { id: '', name: '  Nguyen Van A  ' },
            { name: 'Nguyen Van B' },
          ],
        },
      ],
    });

    expect(saved.teams).toHaveLength(1);
    expect(saved.teams[0]).toMatchObject({
      name: 'Team X',
      members: expect.arrayContaining([
        expect.objectContaining({ name: 'Nguyen Van A' }),
        expect.objectContaining({ name: 'Nguyen Van B' }),
      ]),
    });
    expect(saved.teams[0].id).toMatch(/^team-/);

    const firstMember = saved.teams[0].members.find(
      (member) => normalizeName(member.name) === normalizeName('Nguyen Van A'),
    );
    const secondMember = saved.teams[0].members.find(
      (member) => normalizeName(member.name) === normalizeName('Nguyen Van B'),
    );
    expect(firstMember?.id).toMatch(/^team-/);
    expect(secondMember?.id).toMatch(/^team-/);
    expect(firstMember?.id).not.toBe(secondMember?.id);
    expect(auditEntries).toContainEqual(
      expect.objectContaining({ action: 'team.save', actor: 'system' }),
    );
  });

  it('maps member names accent-insensitively', async () => {
    const { normalizeName, store } = createTeamRosterHarness();

    const roster = await store.setTeamRoster({
      teams: [
        { name: 'Team 1', members: [{ name: 'H\u00f2a' }] },
      ],
    });

    const mapping = store.mapMemberNamesToTeams(roster);
    expect(mapping.get(normalizeName('HOA'))).toEqual({
      team: 'Team 1',
      name: 'H\u00f2a',
    });
  });

  it('syncs MST rows with renamed members through previous roster ids', async () => {
    const { normalizeName, store } = createTeamRosterHarness();

    const baseRoster = await store.setTeamRoster({
      teams: [
        { name: 'Team 1', members: [{ name: 'Phuong' }] },
      ],
    });

    const renamedRoster = await store.setTeamRoster({
      teams: baseRoster.teams.map((team) => ({
        ...team,
        members: team.members.map((member) =>
          normalizeName(member.name) === normalizeName('Phuong')
            ? { ...member, name: 'Ph\u01b0\u01a1ng Nguy\u1ec5n' }
            : member,
        ),
      })),
    });

    const result = store.applyTeamRosterToMST(
      renamedRoster,
      [
        {
          mst: '555',
          company: 'Cong ty X',
          person_import: 'Phuong',
          person_export: '',
          team: 'Team 9',
        },
      ],
      { previousRoster: baseRoster },
    );

    expect(result.changed).toBe(true);
    expect(result.rows[0]).toMatchObject({
      person_import: 'Ph\u01b0\u01a1ng Nguy\u1ec5n',
      team: 'Team 1',
    });
  });

  it('emits an initial snapshot and subsequent updates to subscribers', async () => {
    const { store } = createTeamRosterHarness();
    const snapshots = [];

    const unsubscribe = store.subscribeTeamRoster((snapshot) => {
      snapshots.push(snapshot);
    });

    await store.setTeamRoster({
      teams: [
        { name: 'Team QA', members: [{ name: 'Lan' }] },
      ],
    });

    unsubscribe();

    expect(snapshots.length).toBeGreaterThan(1);
    expect(snapshots.at(-1)).toMatchObject({
      teams: [expect.objectContaining({ name: 'Team QA' })],
    });
  });
});

// v4-save-paths 8.21: lưu Tổ đội chờ máy chủ; cache chỉ đổi sau khi máy chủ xác nhận; trả kết quả đồng bộ gán MST.
describe('teamRosterStore.saveTeamRoster (v4-save-paths 8.21)', () => {
  const next = { teams: [{ name: 'Team QA', members: [{ name: 'Lan' }] }] };

  it('thành công: gửi một lần, cache = roster máy chủ trả về, trả mstSync, ghi nhật ký', async () => {
    const { store, storage, writeRemote, auditEntries } = createTeamRosterHarness();

    const result = await store.saveTeamRoster(next, { actor: 'admin' });

    expect(writeRemote).toHaveBeenCalledTimes(1);
    expect(writeRemote.mock.calls[0][0]).toBe('team_test_key');
    expect(result.mstSync).toEqual({ status: 'synced', updatedRows: 2, historyCount: 1 });
    expect(result.roster.teams[0]).toMatchObject({ name: 'Team QA', members: [expect.objectContaining({ name: 'Lan' })] });
    expect(JSON.parse(storage.get('team_test_key'))).toEqual(result.roster);
    expect(auditEntries[0]).toMatchObject({ actor: 'admin', action: 'team.save' });
    expect(await store.setTeamRoster(next, { actor: 'admin' })).toEqual(result.roster);
  });

  it('máy chủ lỗi: ném câu lỗi, cache không đổi, không ghi nhật ký', async () => {
    const { store, storage, remote, auditEntries } = createTeamRosterHarness();
    remote.fail = 'Bạn không có quyền quản lý tổ đội.';

    await expect(store.saveTeamRoster(next, { actor: 'nv' })).rejects.toThrow('Bạn không có quyền quản lý tổ đội.');
    expect(storage.has('team_test_key')).toBe(false);
    expect(auditEntries).toEqual([]);
  });
});

describe('teamRosterStore.mapMemberNamesToTeams voi ten goi khac (team-roster-upgrade 5.7)', () => {
  const store = createTeamRosterStore({});
  const rosterCoAlias = () => JSON.parse(JSON.stringify({
    version: 1,
    teams: [
      { id: 't1', name: 'Tổ 1', members: [{ id: 'minh', name: 'Trần Văn Minh' }] },
      {
        id: 't2', name: 'Tổ 2', members: [
          { id: 'huong', name: 'Nguyễn Thị Hương', aliases: ['Huong NT'] },
          { id: 'lan', name: 'Lan' },
        ],
      },
    ],
  }));

  it('ten chinh va ten goi khac tro ve cung mot nguoi', () => {
    const map = store.mapMemberNamesToTeams(rosterCoAlias());
    expect(map.get('nguyen thi huong')).toEqual({ team: 'Tổ 2', name: 'Nguyễn Thị Hương' });
    expect(map.get('huong nt')).toEqual({ team: 'Tổ 2', name: 'Nguyễn Thị Hương' });
    expect(map.size).toBe(4);
  });

  it('ten goi khac trung ten chinh cua nguoi khac: ten chinh thang', () => {
    const map = store.mapMemberNamesToTeams({
      version: 1,
      teams: [
        { id: 'tx', name: 'Tổ X', members: [{ id: 'an', name: 'An', aliases: ['Lan'] }] },
        { id: 'ty', name: 'Tổ Y', members: [{ id: 'lan', name: 'Lan' }] },
      ],
    });
    expect(map.get('lan')).toEqual({ team: 'Tổ Y', name: 'Lan' });
  });

  it('roster khong co aliases: map dung nhu hien nay', () => {
    const map = store.mapMemberNamesToTeams({
      version: 1,
      teams: [{ id: 'tx', name: 'Tổ X', members: [{ id: 'an', name: 'An' }] }],
    });
    expect(map.size).toBe(1);
    expect(map.get('an')).toEqual({ team: 'Tổ X', name: 'An' });
  });
});

describe('teamRosterStore — kind nhóm quản lý (manager-dates 3.2)', () => {
  it('setTeamRoster giữ kind management qua vòng sanitize', async () => {
    const { store } = createTeamRosterHarness();
    const saved = await store.setTeamRoster({
      teams: [
        { id: 'team-ban-quan-ly', name: 'Ban quản lý', kind: 'management', members: [{ id: 'son', name: 'Sơn' }] },
        { id: 'team-to-1', name: 'Tổ 1', members: [] },
      ],
    });
    expect(saved.teams[0].kind).toBe('management');
    expect('kind' in saved.teams[1]).toBe(false);
  });
});
