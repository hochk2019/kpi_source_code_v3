import { describe, expect, it } from 'vitest';

import { syncMstAssignmentsWithRoster } from '../../server-v4/src/modules/mst-assignments/mstRosterSync.ts';

// v4-save-paths 8.6: lưu Tổ đội kéo theo gán MST trong cùng giao dịch (design C.6, QĐ-05).
const NOW = '2026-11-24T03:10:00.000Z';
const MEMBERS = [
  { id: 'm1', full_name: 'Phương', team_id: 't1', team_name: 'Team 1' },
  { id: 'm2', full_name: 'Hạnh', team_id: 't1', team_name: 'Team 1' },
  { id: 'm3', full_name: 'Tuấn', team_id: 't2', team_name: 'Team 2' },
];
const assignment = (overrides = {}) => ({
  id: 'a1', tax_code: '0101234567', effective_from: '2026-01-01', effective_to: '',
  import_member_id: 'm1', export_member_id: 'm2', person_import_name: 'Phương', person_export_name: 'Hạnh',
  team_id: 't1', team_name: 'Team 1', ...overrides,
});

function createClient({ members = MEMBERS, rows = [assignment()] } = {}) {
  const log = [];
  const query = async (sql, params) => {
    log.push({ sql: `${sql}`, params });
    if (/^SELECT tm\.id/.test(sql)) return { rows: members };
    if (/^SELECT ma\.id/.test(sql)) return { rows };
    return { rows: [], rowCount: 1 };
  };
  return { log, client: { query } };
}
const run = (client) => syncMstAssignmentsWithRoster(client, { actor: 'admin', now: NOW });
const update = (log) => log.find(({ sql }) => /^UPDATE mst_assignments/.test(sql));
const events = (log) => log.find(({ sql }) => /^INSERT INTO mst_assignment_events/.test(sql));
/** Tham số câu UPDATE theo từng dòng: [id, import_member_id, export_member_id, person_import, person_export, team_id, team]. */
const updatedRows = (log) => {
  const params = update(log)?.params;
  return params ? params[0].map((_, index) => params.slice(0, 7).map((column) => column[index])) : [];
};

describe('syncMstAssignmentsWithRoster', () => {
  it('không có gì đổi: chỉ khóa và đọc, không có câu ghi', async () => {
    const { client, log } = createClient();
    expect(await run(client)).toEqual({ status: 'synced', updatedRows: 0, historyCount: 0 });
    expect(log[0].sql).toBe("SELECT pg_advisory_xact_lock(hashtext('mst_assignments'))");
    expect(log.filter(({ sql }) => /^(INSERT|UPDATE|DELETE)\b/.test(sql))).toEqual([]);
  });

  it('nhân viên đổi tên: dòng gán theo khóa ngoại nhận tên mới, ghi một sự kiện update', async () => {
    const members = [{ ...MEMBERS[0], full_name: 'Phương A' }, MEMBERS[1], MEMBERS[2]];
    const { client, log } = createClient({ members });

    expect(await run(client)).toEqual({ status: 'synced', updatedRows: 1, historyCount: 1 });
    expect(updatedRows(log)).toEqual([['a1', 'm1', 'm2', 'Phương A', 'Hạnh', 't1', 'Team 1']]);
    expect(update(log).params[7]).toBe('admin');
    const event = events(log);
    expect(event.params.slice(0, 3)).toEqual([['a1'], ['0101234567'], ['update']]);
    expect(JSON.parse(event.params[3][0])).toEqual({ field: 'person_import', from: 'Phương', to: 'Phương A', rowKey: '0101234567__2026-01-01__', mst: '0101234567' });
    expect(event.params.slice(4)).toEqual(['admin', NOW]);
  });

  it('nhân viên chuyển tổ: tổ của dòng gán theo tổ của người phụ trách nhập; không ghi lịch sử', async () => {
    const members = [{ ...MEMBERS[0], team_id: 't2', team_name: 'Team 2' }, MEMBERS[1], MEMBERS[2]];
    const { client, log } = createClient({ members });

    expect(await run(client)).toEqual({ status: 'synced', updatedRows: 1, historyCount: 0 });
    expect(updatedRows(log)).toEqual([['a1', 'm1', 'm2', 'Phương', 'Hạnh', 't2', 'Team 2']]);
    expect(events(log)).toBeUndefined();
  });

  it('không có người phụ trách nhập thì tổ theo người phụ trách xuất', async () => {
    const rows = [assignment({ import_member_id: null, person_import_name: '', export_member_id: 'm3', person_export_name: 'Tuấn' })];
    const { client, log } = createClient({ rows });
    await run(client);
    expect(updatedRows(log)).toEqual([['a1', null, 'm3', '', 'Tuấn', 't2', 'Team 2']]);
  });

  it('nhân viên đã bị xóa khỏi Tổ đội: giữ tên đã lưu và tổ cũ, không ghi gì', async () => {
    const rows = [assignment({ import_member_id: null, export_member_id: null, person_import_name: 'Người cũ', person_export_name: 'Người cũ 2', team_id: null, team_name: 'Team cũ' })];
    const { client, log } = createClient({ rows });
    expect(await run(client)).toEqual({ status: 'synced', updatedRows: 0, historyCount: 0 });
    expect(update(log)).toBeUndefined();
  });

  it('tên đã lưu khớp một nhân viên (chưa có khóa ngoại): gắn khóa ngoại, tên theo Tổ đội', async () => {
    const rows = [assignment({ import_member_id: null, person_import_name: 'tuan', export_member_id: null, person_export_name: '', team_id: null, team_name: '' })];
    const { client, log } = createClient({ rows });

    expect(await run(client)).toEqual({ status: 'synced', updatedRows: 1, historyCount: 1 });
    expect(updatedRows(log)).toEqual([['a1', 'm3', null, 'Tuấn', '', 't2', 'Team 2']]);
    expect(JSON.parse(events(log).params[3][0])).toMatchObject({ field: 'person_import', from: 'tuan', to: 'Tuấn' });
  });

  it('nhiều dòng: một câu UPDATE cho mọi dòng đổi, dòng không đổi không bị ghi', async () => {
    const members = [{ ...MEMBERS[0], full_name: 'Phương A' }, { ...MEMBERS[1], full_name: 'Hạnh B' }, MEMBERS[2]];
    const rows = [
      assignment(),
      assignment({ id: 'a2', tax_code: '0107654321', import_member_id: 'm3', person_import_name: 'Tuấn', export_member_id: null, person_export_name: '', team_id: 't2', team_name: 'Team 2' }),
      assignment({ id: 'a3', tax_code: '0100000003', effective_to: '2026-12-31' }),
    ];
    const { client, log } = createClient({ members, rows });

    expect(await run(client)).toEqual({ status: 'synced', updatedRows: 2, historyCount: 4 });
    expect(log.filter(({ sql }) => /^UPDATE mst_assignments/.test(sql))).toHaveLength(1);
    expect(updatedRows(log).map((entry) => entry[0])).toEqual(['a1', 'a3']);
    expect(JSON.parse(events(log).params[3][3]).rowKey).toBe('0100000003__2026-01-01__2026-12-31');
  });
});